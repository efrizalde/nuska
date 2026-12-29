"use client";

import { markdown } from "@codemirror/lang-markdown";
import { basicSetup, EditorView } from "codemirror";
import Link from "next/link";
import { memo, useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
import { ActionIcon } from "../action-icon";
import { enhanceMarkdown } from "../markdown/enhance";
import { clearDraft, forgetPaste, loadDraft, saveDraft, savedEditKey, type Draft } from "../../lib/local";
import { DeletedResult, PublishedResult } from "./paste-results";

const utf8 = new TextEncoder();
const MAX_BYTES = 512 * 1024;
const tabs = ["Text", "Preview", "How"] as const;
const expiries = [
  { value: "never", label: "Never expires" },
  { value: "1h", label: "1 hour" },
  { value: "1d", label: "1 day" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
] as const;
type Expiry = (typeof expiries)[number]["value"];
type CreateResult = { slug: string; title: string | null; url: string; editKey: string };
type Props =
  | { mode: "create"; turnstileSiteKey?: string; howExampleHtml?: string }
  | { mode: "edit"; slug: string; initialTitle: string | null; initialContent: string; howExampleHtml?: string };

declare global {
  interface Window {
    turnstile?: {
      render(el: HTMLElement, opts: { sitekey: string; callback: (token: string) => void; "expired-callback"?: () => void }): string;
      reset(widgetId?: string): void;
    };
  }
}

const errors: Record<string, string> = {
  invalid: "Check the fields and try again.",
  too_large: "This paste is over 512 KiB. Shorten the text before publishing or saving.",
  conflict: "That URL name is already taken. Choose another one.",
  not_found: "We couldn't find this paste. Check the link.",
  expired: "This paste has expired and can no longer be changed.",
  forbidden: "That edit key didn't work. Check that you're using the key for this paste.",
  unavailable: "We can't complete this request right now. Try again later.",
  rate_limited: "Too many requests. Wait a while before trying again.",
  internal_error: "We couldn't complete the request. Try again.",
};

export function PasteEditor(props: Props) {
  const editing = props.mode === "edit";
  const editSlug = props.mode === "edit" ? props.slug : null;
  const id = useId();
  const [title, setTitle] = useState(props.mode === "edit" ? (props.initialTitle ?? "") : "");
  const [slug, setSlug] = useState("");
  const [expiry, setExpiry] = useState<Expiry | "">(editing ? "" : "never");
  const [content, setContent] = useState(props.mode === "edit" ? props.initialContent : "");
  const [editKey, setEditKey] = useState("");
  const draftKey = editSlug ? `edit:${editSlug}` : "new";
  const [preview, setPreview] = useState({ source: "", html: "", error: "" });
  const [retry, setRetry] = useState(0);
  const [tab, setTab] = useState<(typeof tabs)[number]>("Text");
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [created, setCreated] = useState<CreateResult | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [draftChoice, setDraftChoice] = useState<Draft | null>(null);
  const [editorReady, setEditorReady] = useState(false);
  const [floatingOpen, setFloatingOpen] = useState(false);
  const [floatingPhase, setFloatingPhase] = useState<"hidden" | "visible" | "hiding">("hidden");
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileRef = useRef<HTMLDivElement>(null);
  const turnstileWidget = useRef<string | undefined>(undefined);
  const turnstileSiteKey = props.mode === "create" ? props.turnstileSiteKey : undefined;
  const editorRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const howRef = useRef<HTMLDivElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const floatingDockRef = useRef<HTMLDivElement>(null);
  const floatingToggleRef = useRef<HTMLButtonElement>(null);
  const skipDirtyRef = useRef(false);
  const initial = useRef(props.mode === "edit" ? props.initialContent : "");
  const bytes = useMemo(() => utf8.encode(content).length, [content]);
  const overLimit = bytes > MAX_BYTES;
  const empty = !content.trim();
  const canReset = !editing && (Boolean(content || title || slug) || expiry !== "never");
  const previewPending = !empty && !overLimit && preview.source !== content;
  const previewUpdating = previewPending && Boolean(preview.html);
  const previewError = overLimit ? errors.too_large : preview.source === content ? preview.error : "";

  useEffect(() => {
    if (created || deleted || !editorRef.current) return;
    const view = new EditorView({
      parent: editorRef.current,
      doc: initial.current,
      extensions: [
        basicSetup,
        markdown(),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": "Markdown source", spellcheck: "false" }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            setContent(update.state.doc.toString());
            if (!skipDirtyRef.current) setDirty(true);
          }
        }),
      ],
    });
    viewRef.current = view;
    queueMicrotask(() => {
      setEditorReady(true);
      if (editSlug) setEditKey(savedEditKey(editSlug) ?? "");
      const draft = loadDraft(draftKey);
      if (draft && editing && props.mode === "edit") {
        if (draft.content !== props.initialContent || draft.title !== (props.initialTitle ?? "")) setDraftChoice(draft);
      } else if (draft && (draft.title || draft.slug || draft.expiry !== "never" || draft.content)) {
        setTitle(draft.title);
        setSlug(draft.slug);
        setExpiry((draft.expiry as Expiry | "") || "never");
        if (draft.content) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: draft.content } });
        setNotice(draft.content ? "Draft restored." : "");
      }
    });
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [created, deleted]);

  useEffect(() => {
    if (!turnstileSiteKey || created || deleted || !turnstileRef.current) return;
    const render = () => {
      if (!turnstileRef.current || turnstileWidget.current !== undefined) return;
      turnstileWidget.current = window.turnstile?.render(turnstileRef.current, {
        sitekey: turnstileSiteKey,
        callback: setTurnstileToken,
        "expired-callback": () => setTurnstileToken(""),
      });
    };
    if (window.turnstile) {
      render();
      return () => { turnstileWidget.current = undefined; };
    }
    const scriptUrl = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    let script = document.querySelector<HTMLScriptElement>(`script[src="${scriptUrl}"]`);
    if (!script) {
      script = document.createElement("script");
      script.src = scriptUrl;
      script.async = true;
      document.head.append(script);
    }
    script.addEventListener("load", render, { once: true });
    return () => {
      script?.removeEventListener("load", render);
      turnstileWidget.current = undefined;
    };
  }, [turnstileSiteKey, created, deleted]);

  useEffect(() => {
    if (!dirty || created || deleted) return;
    const timer = setTimeout(() => saveDraft(draftKey, { title, slug, expiry, content }), 500);
    return () => clearTimeout(timer);
  }, [dirty, created, deleted, title, slug, expiry, content, draftKey]);

  function applyDraft(draft: Draft) {
    setTitle(draft.title);
    setExpiry((draft.expiry as Expiry | "") || "");
    const view = viewRef.current;
    if (view) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: draft.content } });
    else { initial.current = draft.content; setContent(draft.content); }
    setDraftChoice(null);
  }

  useEffect(() => {
    if (tab === "Text") viewRef.current?.requestMeasure();
  }, [tab]);

  useEffect(() => {
    if (tab !== "Preview" || empty || overLimit || preview.source === content) return;
    const controller = new AbortController();
    (async () => {
      try {
        const response = await fetch("/api/markdown/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content }),
          signal: controller.signal,
        });
        const body = await response.json();
        if (!response.ok) throw new Error(response.status === 503
          ? "Preview isn't available right now. Your text is still in the editor."
          : response.status === 429 ? errors.rate_limited : "We couldn't render the preview. Try again.");
        if (typeof body.html !== "string") throw new Error("We couldn't read the preview. Try again.");
        if (!controller.signal.aborted) setPreview({ source: content, html: body.html, error: "" });
      } catch (failure) {
        if (!controller.signal.aborted) setPreview({ source: content, html: "", error: failure instanceof Error ? failure.message : "We couldn't load the preview. Try again." });
      }
    })();
    return () => controller.abort();
  }, [tab, content, empty, overLimit, preview.source, retry]);

  useEffect(() => {
    if (tab !== "Preview" || previewPending || !previewRef.current || !preview.html || empty || previewError) return;
    return enhanceMarkdown(previewRef.current);
  }, [preview.html, previewPending, tab, empty, previewError]);

  useEffect(() => {
    if (tab !== "How" || !howRef.current || !props.howExampleHtml) return;
    return enhanceMarkdown(howRef.current);
  }, [tab, props.howExampleHtml]);

  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);

  useEffect(() => {
    if (editing || created || deleted) return;
    const target = submitButtonRef.current;
    if (!target) return;
    const updateVisibility = (visible: boolean) => {
      if (!visible) {
        setFloatingPhase("visible");
        return;
      }
      setFloatingOpen(false);
      setFloatingPhase((current) => (current === "visible" ? "hiding" : current));
      const active = document.activeElement;
      if (active instanceof HTMLElement && floatingDockRef.current?.contains(active)) {
        if (!target.disabled) target.focus({ preventScroll: true });
        else viewRef.current?.focus();
      }
    };
    if (typeof IntersectionObserver === "undefined") {
      const check = () => {
        const rect = target.getBoundingClientRect();
        updateVisibility(rect.top < window.innerHeight && rect.bottom > 0);
      };
      check();
      window.addEventListener("scroll", check, { passive: true });
      window.addEventListener("resize", check, { passive: true });
      return () => {
        window.removeEventListener("scroll", check);
        window.removeEventListener("resize", check);
      };
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        updateVisibility(entry.isIntersecting);
      },
      { threshold: 0.1 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [editing, created, deleted]);

  useEffect(() => {
    if (floatingPhase !== "hiding") return;
    const dock = floatingDockRef.current;
    if (!dock) return;
    let cancelled = false;
    const finish = () => {
      if (!cancelled) setFloatingPhase((current) => (current === "hiding" ? "hidden" : current));
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      if (cancelled) return;
      const animations = typeof dock.getAnimations === "function" ? dock.getAnimations() : [];
      if (animations.length === 0) {
        finish();
        return;
      }
      timer = setTimeout(finish, 700);
      void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
        if (timer !== undefined) clearTimeout(timer);
        finish();
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [floatingPhase]);

  useEffect(() => {
    if (!floatingOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !floatingDockRef.current?.contains(event.target)) {
        setFloatingOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const wasInside = document.activeElement instanceof Node && floatingDockRef.current?.contains(document.activeElement);
      setFloatingOpen(false);
      if (wasInside) floatingToggleRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [floatingOpen]);

  function resetDraft() {
    if (busy || editing || !canReset) return;
    if (!window.confirm("Clear this draft and start fresh? Your unsaved text and options in this browser will be removed.")) return;
    clearDraft(draftKey);
    initial.current = "";
    const view = viewRef.current;
    if (view && view.state.doc.length > 0) {
      skipDirtyRef.current = true;
      try {
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: "" } });
      } finally {
        skipDirtyRef.current = false;
      }
    }
    setContent("");
    setTitle("");
    setSlug("");
    setExpiry("never");
    setPreview({ source: "", html: "", error: "" });
    setDirty(false);
    setError("");
    setNotice("Draft cleared.");
    setOptionsOpen(false);
    setFloatingOpen(false);
    setTab("Text");
    requestAnimationFrame(() => viewRef.current?.focus());
  }

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(`${label} copied.`);
    } catch {
      setNotice("Couldn't copy it. Select the text and copy it yourself.");
    }
  }

  async function save() {
    if (busy || empty || overLimit) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(editSlug ? `/api/pastes/${editSlug}` : "/api/pastes", {
        method: editSlug ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", ...(editSlug && { "X-Paste-Edit-Key": editKey }) },
        body: JSON.stringify({ title: title || null, content, ...(!editSlug && slug && { slug }), ...(expiry && { expiry }), ...(turnstileToken && { turnstileToken }) }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (!editSlug && turnstileSiteKey) {
          setTurnstileToken("");
          window.turnstile?.reset(turnstileWidget.current);
        }
        setError(body.error === "invalid" && body.field ? `Check the ${body.field === "slug" ? "custom URL" : body.field} field and try again.` : errors[body.error] ?? errors.internal_error);
        if (["slug", "title", "expiry"].includes(body.field) || body.error === "conflict") setOptionsOpen(true);
        return;
      }
      setDirty(false);
      clearDraft(draftKey);
      if (editing) setNotice("Changes saved.");
      else setCreated({ slug: body.slug, title: typeof body.title === "string" ? body.title : title.trim() || null, url: body.url, editKey: body.editKey });
    } catch {
      setError("We couldn't reach the server. Your text is still in the editor. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy || !editSlug || !window.confirm("Delete this paste permanently? You can't undo this.")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/pastes/${editSlug}`, { method: "DELETE", headers: { "X-Paste-Edit-Key": editKey } });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(errors[body.error] ?? errors.internal_error);
        return;
      }
      setDeleted(true);
      setDirty(false);
      if (editSlug) { forgetPaste(editSlug); clearDraft(draftKey); }
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (deleted) {
    return <DeletedResult slug={editSlug!} />;
  }

  if (created) {
    return <PublishedResult paste={created} title={created.title ?? ""} notice={notice} onCopy={(value, label) => void copy(value, label)} onNew={() => { initial.current = ""; turnstileWidget.current = undefined; setTurnstileToken(""); setEditorReady(false); setCreated(null); setContent(""); setTitle(""); setSlug(""); setExpiry("never"); setPreview({ source: "", html: "", error: "" }); setNotice(""); setTab("Text"); setFloatingOpen(false); setFloatingPhase("hidden"); }} />;
  }

  return (
    <form onInvalidCapture={(event) => { setOptionsOpen(true); setFloatingOpen(false); const field = event.target as HTMLInputElement; requestAnimationFrame(() => field.focus()); }} onSubmit={(event) => { event.preventDefault(); void save(); }}>
      {draftChoice && (
        <div className="message draft-notice" role="status">
          A draft saved in this browser on {new Date(draftChoice.savedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })} differs from the published paste.
          <button type="button" className="button secondary" onClick={() => applyDraft(draftChoice)}>Restore draft</button>
          <button type="button" className="button secondary" onClick={() => { clearDraft(draftKey); setDraftChoice(null); }}>Discard draft</button>
        </div>
      )}
      <div className="glass-surface workspace" inert={busy || undefined}>
        <div className="workspace-bar">
          <div className="workspace-tabs" role="tablist" aria-label="Writing workspace">
            {tabs.map((name, index) => (
              <button
                key={name}
                id={`${id}-tab-${name}`}
                type="button"
                role="tab"
                aria-selected={tab === name}
                aria-controls={`${id}-panel-${name}`}
                tabIndex={tab === name ? 0 : -1}
                onClick={() => setTab(name)}
                onKeyDown={(event) => {
                  const next = event.key === "ArrowRight" ? (index + 1) % tabs.length : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
                  if (next < 0) return;
                  event.preventDefault();
                  setTab(tabs[next]);
                  document.getElementById(`${id}-tab-${tabs[next]}`)?.focus();
                }}
              >{name}</button>
            ))}
          </div>
          <span className="workspace-format">Markdown</span>
        </div>

        <div id={`${id}-panel-Text`} role="tabpanel" aria-labelledby={`${id}-tab-Text`} hidden={tab !== "Text"} className="text-pane" aria-busy={!editorReady}>
          <div className="editor-host" ref={editorRef} />
          {editorReady && empty && <div className="editor-placeholder" aria-hidden="true">Write or paste your Markdown here.<span>Need the syntax? Open the How tab.</span></div>}
        </div>
        <div id={`${id}-panel-Preview`} role="tabpanel" aria-labelledby={`${id}-tab-Preview`} hidden={tab !== "Preview"} className="preview-pane" tabIndex={0} aria-busy={previewPending}>
          <div className="preview-status" role="status" data-active={previewPending || undefined}>
            {previewPending ? <><ActionIcon name="loading" />{previewUpdating ? "Updating preview…" : "Loading preview…"}</> : ""}
          </div>
          {empty ? <div className="pane-empty"><h2>Nothing to preview yet</h2><p>Add some text in the Text tab to see how it will look.</p><button type="button" className="button secondary" onClick={() => { setTab("Text"); requestAnimationFrame(() => viewRef.current?.focus()); }}><ActionIcon name="edit" />Start writing</button></div>
            : previewError ? <div className="pane-empty"><h2>Couldn&apos;t load the preview</h2><p role="alert">{previewError}</p>{!overLimit && <button type="button" className="button secondary" onClick={() => { setPreview({ source: "", html: "", error: "" }); setRetry((value) => value + 1); }}><ActionIcon name="retry" />Retry preview</button>}</div>
            : <article className="markdown-body" ref={previewRef} data-updating={previewUpdating || undefined} dangerouslySetInnerHTML={{ __html: preview.html }} />}
        </div>
        <div id={`${id}-panel-How`} role="tabpanel" aria-labelledby={`${id}-tab-How`} hidden={tab !== "How"} className="how-pane" tabIndex={0}>
          <HowGuide howExampleHtml={props.howExampleHtml} howRef={howRef} />
        </div>
        <div className="workspace-status">
          <span className="workspace-state" role="status">{!editorReady ? <><ActionIcon name="loading" />Loading editor…</> : dirty ? "Unsaved changes" : editing ? "Published version" : "New paste"}</span>
          <span hidden={!editorReady} className={`workspace-bytes${overLimit ? " limit-error" : ""}`}>{bytes.toLocaleString("en-US")} / {MAX_BYTES.toLocaleString("en-US")} bytes{overLimit ? " (over limit)" : ""}</span>
        </div>
      </div>

      <details className="paste-options" open={optionsOpen}>
        <summary onClick={(event) => { event.preventDefault(); setOptionsOpen((value) => !value); }}>Publishing options <span>{title || (expiry && expiry !== "never" ? `Expires in ${expiries.find((option) => option.value === expiry)?.label}` : "Title, URL & expiry")}</span></summary>
        <fieldset disabled={busy} className="options-fields">
          <label>Title <span className="field-hint">Optional</span><input className="field" value={title} maxLength={200} placeholder={editing ? "Optional title" : "Leave blank to use the first heading"} onChange={(event) => { setTitle(event.target.value); setDirty(true); }} /></label>
          {!editing && <label>Custom URL <span className="field-hint">Optional</span><input className="field" value={slug} minLength={3} maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="your-page-name" onChange={(event) => { setSlug(event.target.value.toLowerCase()); setDirty(true); }} /><span className="field-help">3 to 80 lowercase letters, digits, or hyphens. Leave blank to generate a name from your title.</span></label>}
          <label>Expiry<select className="field" value={expiry} onChange={(event) => { setExpiry(event.target.value as Expiry | ""); setDirty(true); }}>{editing && <option value="">Keep current expiry</option>}{expiries.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        </fieldset>
      </details>
      {editing && <label className="edit-key-field">Edit key<input className="field" type="password" value={editKey} disabled={busy} onChange={(event) => setEditKey(event.target.value)} autoComplete="off" spellCheck={false} required placeholder="Enter your edit key to save changes" /></label>}
      {turnstileSiteKey && <div className="turnstile-widget" ref={turnstileRef} />}
      {error && <p className="message error-message" role="alert">{error}</p>}
      {notice && <p className="message" role="status">{notice}</p>}
      <div className="publish-row">
        <p>Unlisted, not private.<span>Anyone with the link can read it.</span></p>
        <div className="publish-actions">
          {editing ? (
            <button type="button" className="button danger" disabled={busy || !editKey} onClick={() => void remove()}><ActionIcon name="delete" />Delete paste</button>
          ) : (
            <button type="button" className="button secondary" disabled={busy || !canReset} onClick={resetDraft}><ActionIcon name="reset" />Reset</button>
          )}
          <button ref={submitButtonRef} type="submit" disabled={busy || overLimit || empty || (editing && !editKey)} className="button primary" aria-busy={busy}><ActionIcon name={busy ? "loading" : editing ? "save" : "publish"} />{busy ? "Working…" : editing ? "Save changes" : "Publish paste"}</button>
        </div>
      </div>
      {!editing && (
        <div
          ref={floatingDockRef}
          className="floating-dock"
          data-state={floatingPhase}
          data-open={floatingOpen ? "true" : "false"}
          hidden={floatingPhase === "hidden"}
          inert={floatingPhase !== "visible" || undefined}
          aria-hidden={floatingPhase !== "visible" || undefined}
        >
          <div id={`${id}-floating-actions`} className="floating-tray" inert={!floatingOpen || undefined} aria-hidden={!floatingOpen || undefined}>
            <button type="button" className="button secondary floating-action floating-action-reset" disabled={busy || !canReset} onClick={resetDraft}><ActionIcon name="reset" />Reset</button>
            <button type="submit" className="button primary floating-action floating-action-submit" disabled={busy || overLimit || empty} aria-busy={busy}><ActionIcon name={busy ? "loading" : "publish"} />{busy ? "Working…" : "Publish"}</button>
          </div>
          <button
            ref={floatingToggleRef}
            type="button"
            className="floating-dock-toggle"
            aria-expanded={floatingOpen}
            aria-controls={`${id}-floating-actions`}
            aria-label={floatingOpen ? "Close quick actions" : "Open quick actions"}
            onClick={() => setFloatingOpen((value) => !value)}
          >
            <span className="floating-dock-icon" aria-hidden="true"><ActionIcon name="plus" /></span>
            {!empty && !overLimit && !floatingOpen && <span className="floating-dock-dot" aria-hidden="true" />}
          </button>
        </div>
      )}
    </form>
  );
}

const HowGuide = memo(function HowGuide({ howExampleHtml, howRef }: { howExampleHtml?: string; howRef: RefObject<HTMLDivElement | null> }) {
  return (
    <div className="markdown-body">
      <h2>How to write and publish</h2>
      <p>Write in the Text tab, check the formatting in Preview, then choose Publish paste. Preview and published pages use the same Markdown renderer. This guide covers formatting, diagrams, and what happens after you publish.</p>

      <h3>Text and headings</h3>
      <table><thead><tr><th>Write this</th><th>Result</th></tr></thead><tbody>
        <tr><td><code># H1</code> through <code>###### H6</code></td><td>Six heading levels. Link to a heading with an anchor such as <code>#user-content-your-heading</code>.</td></tr>
        <tr><td><code>**bold**</code> · <code>*italic*</code> · <code>~~strike~~</code></td><td><strong>bold</strong> · <em>italic</em> · <del>strikethrough</del>. You can combine them.</td></tr>
        <tr><td><code>`inline code`</code></td><td>Inline code. Use double backticks around text that contains a backtick.</td></tr>
        <tr><td><code>&gt; A quote</code></td><td>A blockquote. Use <code>&gt;&gt;</code> for a nested quote. Quotes can contain lists and other Markdown.</td></tr>
        <tr><td><code>---</code> or <code>***</code> on a line of its own</td><td>A horizontal rule. Leave a blank line above it so it doesn&apos;t become a heading underline.</td></tr>
        <tr><td>A blank line</td><td>A new paragraph. A single newline usually stays within the same paragraph.</td></tr>
        <tr><td>Two spaces or <code>\</code> at the end of a line</td><td>A line break within a paragraph.</td></tr>
        <tr><td><code>\*</code>, <code>\#</code>, <code>\[</code></td><td>A literal formatting character. The backslash stops Markdown from treating it as syntax.</td></tr>
      </tbody></table>
      <p>You can also underline a heading with <code>===</code> for level 1 or <code>---</code> for level 2. Repeated heading names get numbered anchors, such as <code>#user-content-notes-1</code>.</p>

      <h3>Lists</h3>
      <table><thead><tr><th>Write this</th><th>Result</th></tr></thead><tbody>
        <tr><td><code>- Item</code>, <code>* Item</code>, or <code>+ Item</code></td><td>A bullet list. Indent a sublist under the parent item&apos;s text.</td></tr>
        <tr><td><code>1. Item</code></td><td>A numbered list. The first number sets the starting number.</td></tr>
        <tr><td><code>- [ ] Todo</code> / <code>- [x] Done</code></td><td>Unchecked and checked task boxes. They&apos;re read-only; change the source to update them.</td></tr>
        <tr><td>A blank line, then indented text</td><td>Another paragraph or block in the same list item. Keep it aligned with the item&apos;s text.</td></tr>
      </tbody></table>

      <h3>Links, images, and footnotes</h3>
      <table><thead><tr><th>Write this</th><th>Result</th></tr></thead><tbody>
        <tr><td><code>[label](https://…)</code></td><td>A link. HTTP and HTTPS links open in a new tab.</td></tr>
        <tr><td><code>[label](https://… &quot;title&quot;)</code></td><td>A link with a tooltip.</td></tr>
        <tr><td><code>https://…</code>, <code>www.…</code>, <code>name@mail.com</code></td><td>An automatic link without brackets.</td></tr>
        <tr><td><code>[email](mailto:name@mail.com)</code> / <code>[call](tel:…)</code></td><td>A link that opens the reader&apos;s email or phone app.</td></tr>
        <tr><td><code>[label](/path)</code> / <code>[section](#user-content-notes)</code></td><td>A same-site link or a heading link. Paths starting with <code>./</code> or <code>../</code> also work.</td></tr>
        <tr><td><code>![alt](https://…)</code></td><td>An HTTPS image that loads near the visible part of the page. Use alt text to describe it.</td></tr>
        <tr><td><code>[^1]</code> in text, then <code>[^1]: note</code></td><td>A footnote. The marker links to the note, and the note links back.</td></tr>
      </tbody></table>
      <p>For reference links, write <code>[label][ref]</code> and define <code>[ref]: https://…</code> elsewhere. Angle brackets also work for full URLs and email addresses.</p>
      <p>Links with unsupported addresses, such as <code>javascript:</code> or protocol-relative <code>{"//…"}</code> URLs, won&apos;t open. Non-HTTPS images show their alt text instead. Images don&apos;t send this page&apos;s address as a referrer, but the image host can still receive the reader&apos;s IP address.</p>

      <h3>Tables</h3>
      <p>Separate cells with <code>|</code> and put a separator row below the header. Use <code>:---</code> for left alignment, <code>:---:</code> for center, and <code>---:</code> for right. Escape a pipe inside a cell with <code>\|</code>. Wide tables scroll sideways.</p>

      <h3>Code blocks</h3>
      <p>Put three backticks on a line, add a language name such as <code>python</code>, then write your code. Close the block with three backticks on another line. Tilde fences also work. Use a longer fence if the code itself contains triple backticks.</p>
      <p>Each block has a language label and a copy button. Highlighting follows the reader&apos;s light or dark theme. An unknown language, or no language label, gives you a plain code block. Code is displayed, not executed.</p>
      <p>Supported language names: <code>bash</code> · <code>shell</code> · <code>javascript</code> · <code>typescript</code> · <code>jsx</code> · <code>tsx</code> · <code>json</code> · <code>yaml</code> · <code>toml</code> · <code>css</code> · <code>html</code> · <code>markdown</code> · <code>python</code> · <code>go</code> · <code>rust</code> · <code>java</code> · <code>c</code> · <code>cpp</code> · <code>csharp</code> · <code>php</code> · <code>sql</code> · <code>dockerfile</code> · <code>nginx</code> · <code>text</code></p>
      <p>These aliases work too: <code>js</code> · <code>mjs</code> · <code>cjs</code> · <code>ts</code> · <code>mts</code> · <code>cts</code> · <code>py</code> · <code>sh</code> · <code>zsh</code> · <code>yml</code> · <code>md</code> · <code>c++</code> · <code>c#</code> · <code>cs</code> · <code>golang</code> · <code>rs</code> · <code>htm</code> · <code>plaintext</code> · <code>txt</code></p>

      <h3>Math</h3>
      <p>Wrap inline math in single dollar signs: <code>{"$e^{i\\pi}+1=0$"}</code>. For a centered equation, put <code>$$</code> on separate lines above and below it.</p>
      <p>KaTeX supports fractions, roots, sums, integrals, matrices, Greek letters, and many other math commands. It isn&apos;t a full LaTeX document engine. If an expression isn&apos;t supported or contains an error, it shows as text rather than an equation.</p>

      <h3>Mermaid diagrams</h3>
      <p>Use a code fence with <code>mermaid</code> as the language name, then start the source with a diagram type. Types include <code>flowchart</code> · <code>sequenceDiagram</code> · <code>classDiagram</code> · <code>stateDiagram</code> · <code>erDiagram</code> · <code>gantt</code> · <code>pie</code> · <code>gitGraph</code> · <code>journey</code> · <code>mindmap</code> · <code>timeline</code> · <code>quadrantChart</code> · <code>xychart-beta</code> · <code>block-beta</code> · <code>sankey-beta</code> · <code>kanban</code> · <code>architecture-beta</code> · <code>C4Context</code>.</p>
      <ul>
        <li>Diagrams load as you scroll toward them. There&apos;s no diagram-count limit, but the paste and per-diagram size limits still apply.</li>
        <li>Colors follow the reader&apos;s theme. Changing the theme redraws the diagram and resets its zoom.</li>
        <li>Use trackpad pinch or Ctrl+scroll to zoom where your pointer is. Drag after zooming to move around. Double-click to reset the view. Pinch support depends on the browser; touch-screen pinch isn&apos;t supported.</li>
        <li>Open Diagram source below the diagram to read or copy the Markdown source.</li>
        <li>If a diagram fails, you can retry or check the source. A diagram over 50 KiB won&apos;t render; its source stays available to copy.</li>
      </ul>

      <h3>Writing and drafts</h3>
      <p>The editor uses CodeMirror with Markdown highlighting, line wrapping, undo, redo, and search. Use <code>Ctrl+F</code> or <code>Cmd+F</code> while the editor is focused to search.</p>
      <p>Drafts save in this browser about half a second after you stop making changes. New-paste drafts restore when you return. Use Reset on a new paste to clear the editor, options, and saved browser draft. On an edit page, a draft that differs from the published version gives you a restore or discard choice.</p>
      <p>Drafts don&apos;t sync to other browsers or devices. Storage can be blocked or cleared, and a crash before autosave may lose recent changes. Keep another copy of important text. A draft clears after a successful publish, save, or delete.</p>
      <p>The status bar counts UTF-8 bytes, not characters. Some characters use more than one byte. Your browser may warn before you close or reload with unsaved changes, but don&apos;t rely on that warning as a backup.</p>
      <p>Preview updates when you open the Preview tab. It sends the text to the server for rendering without publishing it. If preview fails, your text stays in the editor.</p>

      <h3>Titles and URLs</h3>
      <p>A title is optional and can be up to 200 characters. Leave it blank when creating a paste and Nuska uses the first Markdown heading, from <code>#</code> through <code>######</code>. The title appears in the browser tab; add a heading in the text if you want it on the page.</p>
      <p>The custom URL field is also optional. Use 3 to 80 lowercase letters, digits, and hyphens, with no leading, trailing, or consecutive hyphens. Names used by the site, such as <code>new</code> and <code>about</code>, are reserved.</p>
      <p>Leave it blank to generate a URL name from the title, up to 64 characters. If the name is taken, Nuska tries a UTC date-and-time suffix, then seconds, then a random name. It also uses a random name when there&apos;s no usable title. If a custom name you entered is taken, choose another. URLs don&apos;t change when you edit a paste.</p>

      <h3>Expiry, editing, and deletion</h3>
      <p>Choose Never expires, 1 hour, 1 day, 7 days, or 30 days. The period starts when you publish. On an edit page, Keep current expiry leaves the existing deadline alone; choosing another period starts it from when you save.</p>
      <p>A published paste shows the time left before it expires, or Never expires.</p>
      <p>Expired pastes can&apos;t be read, edited, or brought back by changing their expiry. Raw and API reads return HTTP 410 while an expired record remains in storage, then 404 after it&apos;s removed.</p>
      <p>Publishing gives you an edit key on the success screen. Save it before leaving. Nuska stores a hash on the server and can&apos;t recover or reset the key. Without it, you can&apos;t edit or delete the paste.</p>
      <p>Choose Save the edit key in this browser to add the paste to <Link href="/mine">My pastes</Link>. This is optional. Anyone using the same browser profile can access saved keys, and clearing site data removes them. Keep a separate copy if you need edit access later.</p>
      <p>Open Edit on a published paste to change its text, title, or expiry. Enter your key, or use the one saved in this browser, then choose Save changes. Delete paste asks for confirmation and permanently removes the paste. Removing an entry from My pastes only forgets the local key; it doesn&apos;t delete the published paste.</p>
      <p>Open Raw on a published paste to read its original Markdown at <code>/your-slug/raw</code>. You don&apos;t need an edit key to read or copy it.</p>
      <p>Choose Save as PDF on a published paste to open your browser&apos;s print window, then pick its PDF option. Nuska loads the images and draws the diagrams first, so a long paste can take a moment. If you use the browser&apos;s print shortcut instead, diagrams you haven&apos;t scrolled to print as source.</p>

      <h3>Limits and privacy</h3>
      <ul>
        <li>A paste can contain up to 512 KiB (524,288 bytes) of UTF-8 text. Each Mermaid diagram can contain up to 50 KiB (51,200 bytes) of source.</li>
        <li>Nuska doesn&apos;t render raw HTML, MDX, scripts, iframes, embeds, or custom CSS. Markdown links and images follow the address rules above.</li>
        <li>Anyone with the link can read and share a paste. Nuska doesn&apos;t list pastes publicly and asks search engines not to index them. A title-based or custom URL can still be guessed. There&apos;s no password protection or end-to-end encryption.</li>
        <li>Publishing, editing, deleting, previews, and failed edit-key attempts have request limits. If you reach one, wait before trying again. A bot check may appear when configured.</li>
      </ul>

      {howExampleHtml && (
        <>
          <h3>Markdown example</h3>
          <p>Here&apos;s how the formatting looks on a published paste. Try the code copy button or open Diagram source to see how the diagram is written.</p>
          <div className="md-example" ref={howRef} dangerouslySetInnerHTML={{ __html: howExampleHtml }} />
        </>
      )}
    </div>
  );
});
