"use client";

import alertIcon from "@iconify-icons/tabler/alert-circle";
import checkIcon from "@iconify-icons/tabler/check";
import copyIcon from "@iconify-icons/tabler/copy";
import maximizeIcon from "@iconify-icons/tabler/maximize";
import retryIcon from "@iconify-icons/tabler/refresh";
import closeIcon from "@iconify-icons/tabler/x";
import { useEffect } from "react";

const utf8 = new TextEncoder();
const MERMAID_MAX_BYTES = 50 * 1024;
let diagramId = 0;
let diagramQueue: Promise<void> = Promise.resolve();

function iconSvg(icon: typeof copyIcon, size = 20): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${icon.width ?? 24} ${icon.height ?? 24}`);
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.innerHTML = icon.body;
  return svg;
}

export function enhanceMarkdown(root: HTMLElement): () => void {
  const inserted: HTMLElement[] = [];
  const dispose: (() => void)[] = [];
  let cancelled = false;

  root.querySelectorAll<HTMLElement>("pre[data-copy]").forEach((pre) => {
    const header = pre.closest(".code-frame")?.querySelector(".code-header");
    if (!header) return;
    const language = header.querySelector(".code-language")?.textContent ?? "";
    const button = document.createElement("button");
    const status = document.createElement("span");
    button.type = "button";
    button.className = "code-copy";
    status.className = "sr-only";
    status.setAttribute("role", "status");
    const setState = (state: "copy" | "copied" | "failed") => {
      const icon = state === "copied" ? checkIcon : state === "failed" ? alertIcon : copyIcon;
      button.replaceChildren(iconSvg(icon));
      button.dataset.state = state;
      button.setAttribute("aria-label", state === "failed" ? `Retry copying ${language} code` : `Copy ${language} code`);
      button.title = state === "copied" ? "Code copied" : state === "failed" ? "Couldn't copy the code. Try again." : `Copy ${language} code`;
    };
    setState("copy");
    let reset: number | undefined;
    let copying = false;
    button.addEventListener("click", async () => {
      if (copying) return;
      copying = true;
      button.setAttribute("aria-busy", "true");
      clearTimeout(reset);
      try {
        await navigator.clipboard.writeText(pre.querySelector("code")?.textContent ?? "");
        if (cancelled) return;
        setState("copied");
        status.textContent = `${language} code copied.`;
      } catch {
        if (cancelled) return;
        setState("failed");
        status.textContent = "Couldn't copy the code. Select the text and copy it yourself.";
        const source = pre.closest("details");
        if (source) source.open = true;
      } finally {
        if (!cancelled) {
          copying = false;
          button.removeAttribute("aria-busy");
          reset = window.setTimeout(() => { setState("copy"); status.textContent = ""; }, 2500);
        }
      }
    });
    header.append(button, status);
    inserted.push(button, status);
    dispose.push(() => clearTimeout(reset));
  });

  root.querySelectorAll("img").forEach((image) => {
    let fallback: HTMLElement | undefined;
    const hidden = image.hidden;
    const onError = () => {
      if (cancelled || fallback) return;
      fallback = document.createElement("span");
      fallback.className = "image-unavailable";
      fallback.textContent = `Couldn't load the image${image.alt ? `: ${image.alt}` : "."}`;
      image.after(fallback);
      image.hidden = true;
      inserted.push(fallback);
    };
    image.addEventListener("error", onError);
    if (image.complete && !image.naturalWidth) onError();
    dispose.push(() => { image.removeEventListener("error", onError); image.hidden = hidden; });
  });

  const blocks = [...root.querySelectorAll<HTMLElement>("pre[data-mermaid]")];
  if (blocks.length) {
    const targets = blocks.flatMap((pre) => {
      const source = pre.closest("details");
      if (!source || pre.hasAttribute("data-mermaid-skip")) return [];
      const target = document.createElement("div");
      target.className = "mermaid-diagram";
      target.tabIndex = 0;
      target.dataset.state = "pending";
      target.setAttribute("role", "group");
      target.setAttribute("aria-label", "Mermaid diagram; source available below");
      target.textContent = "This diagram loads when you scroll to it.";
      source.before(target);
      inserted.push(target);
      return [{ source, target, text: pre.querySelector("code")?.textContent ?? "", near: false, renderedTheme: -1, queued: false, failed: false, resetZoom: undefined as (() => void) | undefined }];
    });
    type Target = (typeof targets)[number];
    const readTheme = () => {
      const style = getComputedStyle(root);
      const color = (name: string) => style.getPropertyValue(name).trim();
      return {
        primaryColor: color("--soft"), primaryTextColor: color("--ink"), primaryBorderColor: color("--control"),
        secondaryColor: color("--paper"), tertiaryColor: color("--soft"),
        lineColor: color("--muted"), textColor: color("--ink"), nodeTextColor: color("--ink"), titleColor: color("--ink"),
        background: color("--code-bg"), edgeLabelBackground: color("--code-bg"),
        mainBkg: color("--soft"), secondBkg: color("--paper"), nodeBkg: color("--soft"), nodeBorder: color("--control"), clusterBkg: color("--soft"),
        attributeBackgroundColorOdd: color("--paper"), attributeBackgroundColorEven: color("--soft"), rowOdd: color("--paper"), rowEven: color("--soft"),
      };
    };
    let palette = readTheme();
    let themeKey = JSON.stringify(palette);
    let generation = 0;
    let refreshViewport = (): void => {};
    const isNearViewport = (entry: Target) => {
      const bounds = entry.target.getBoundingClientRect();
      return bounds.height > 0 && bounds.top <= window.innerHeight + 240 && bounds.bottom >= -240;
    };
    const showError = (entry: Target, message: string, retry = true) => {
      entry.failed = true;
      entry.target.dataset.state = "error";
      entry.target.removeAttribute("role");
      const note = document.createElement("p");
      note.className = "diagram-message";
      note.setAttribute("role", "status");
      note.textContent = message;
      entry.target.replaceChildren(note);
      entry.source.open = true;
      if (!retry) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button secondary";
      const icon = iconSvg(retryIcon, 18);
      icon.classList.add("action-icon");
      button.append(icon, document.createTextNode("Retry diagram"));
      button.addEventListener("click", () => {
        entry.failed = false;
        entry.renderedTheme = -1;
        entry.near = true;
        entry.target.focus({ preventScroll: true });
        schedule(entry);
      });
      entry.target.append(button);
    };
    const schedule = (entry: Target): void => {
      if (cancelled || !entry.near || entry.failed || entry.queued || entry.renderedTheme === generation) return;
      const current = generation;
      entry.queued = true;
      diagramQueue = diagramQueue.then(async () => {
        let phase: "load" | "render" = "load";
        try {
          if (cancelled || !entry.near || current !== generation || !entry.target.isConnected) return;
          if (!isNearViewport(entry)) { entry.near = false; return; }
          if (utf8.encode(entry.text).length > MERMAID_MAX_BYTES) {
            showError(entry, "This diagram is over 50 KiB, so it won't render. You can still read and copy the source below.", false);
            return;
          }
          entry.target.dataset.state = "loading";
          entry.target.setAttribute("aria-busy", "true");
          if (!entry.target.querySelector(":scope > svg")) {
            entry.target.setAttribute("role", "status");
            entry.target.textContent = "Rendering diagram…";
          }
          const [{ default: mermaid }, { default: purify }] = await Promise.all([import("mermaid"), import("dompurify")]);
          if (cancelled || !entry.near || current !== generation || !entry.target.isConnected) return;
          if (!isNearViewport(entry)) { entry.near = false; return; }
          phase = "render";
          mermaid.initialize({
            startOnLoad: false, securityLevel: "strict", htmlLabels: false, suppressErrorRendering: true,
            maxTextSize: MERMAID_MAX_BYTES, logLevel: 5,
            secure: ["secure", "securityLevel", "startOnLoad", "maxTextSize", "maxEdges", "suppressErrorRendering", "htmlLabels", "dompurifyConfig", "theme", "themeVariables", "themeCSS", "fontFamily", "logLevel"],
            theme: "base", fontFamily: "Segoe UI, sans-serif", themeVariables: palette,
          });
          const { svg } = await mermaid.render(`nuska-mermaid-${diagramId++}`, entry.text);
          if (cancelled || current !== generation || !entry.target.isConnected) return;
          const clean = purify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true } });
          entry.target.innerHTML = clean;
          if (!entry.target.querySelector(":scope > svg")) throw new Error("Invalid diagram output");
          entry.resetZoom?.();
          entry.target.dataset.state = "rendered";
          entry.target.setAttribute("role", "img");
          entry.renderedTheme = current;
        } catch {
          if (!cancelled && current === generation && entry.target.isConnected) showError(entry, phase === "load"
            ? "Couldn't load the diagram tool. Check your connection and retry, or read the source below."
            : "Couldn't draw this diagram. Check the source for errors, or retry.");
        } finally {
          entry.queued = false;
          entry.target.removeAttribute("aria-busy");
          if (!cancelled && entry.target.dataset.state === "loading") {
            const rendered = entry.target.querySelector(":scope > svg") !== null;
            entry.target.dataset.state = rendered ? "rendered" : "pending";
            entry.target.setAttribute("role", rendered ? "img" : "group");
            if (!rendered) entry.target.textContent = "This diagram loads when you scroll to it.";
          }
          if (!cancelled) refreshViewport();
          if (!cancelled && entry.near && !entry.failed && entry.renderedTheme !== generation && current !== generation) schedule(entry);
        }
      });
    };
    if (typeof IntersectionObserver !== "undefined") {
      const lookup = new Map<HTMLDivElement, Target>(targets.map((entry) => [entry.target, entry]));
      const viewport = new IntersectionObserver((entries) => {
        for (const record of entries) {
          const entry = lookup.get(record.target as HTMLDivElement);
          if (!entry) continue;
          entry.near = record.isIntersecting;
          if (entry.near) schedule(entry);
        }
      }, { rootMargin: "240px 0px" });
      targets.forEach((entry) => viewport.observe(entry.target));
      dispose.push(() => viewport.disconnect());
    } else {
      let frame: number | undefined;
      const onViewport = () => {
        if (cancelled || frame !== undefined) return;
        frame = window.requestAnimationFrame(() => {
          frame = undefined;
          if (cancelled) return;
          for (const entry of targets) {
            entry.near = isNearViewport(entry);
            if (entry.near) schedule(entry);
          }
        });
      };
      refreshViewport = onViewport;
      document.addEventListener("scroll", onViewport, { capture: true, passive: true });
      window.addEventListener("resize", onViewport);
      onViewport();
      dispose.push(() => {
        document.removeEventListener("scroll", onViewport, true);
        window.removeEventListener("resize", onViewport);
        if (frame !== undefined) window.cancelAnimationFrame(frame);
      });
    }
    const enableZoom = (entry: Target): void => {
      let x = 0, y = 0, scale = 1;
      const svg = () => entry.target.querySelector<SVGSVGElement>(":scope > svg");
      const apply = () => {
        const el = svg();
        if (!el) return;
        el.style.transformOrigin = "0 0";
        el.style.transform = scale === 1 && x === 0 && y === 0 ? "" : `translate(${x}px, ${y}px) scale(${scale})`;
      };
      entry.resetZoom = () => { x = 0; y = 0; scale = 1; apply(); };
      entry.target.addEventListener("wheel", (event) => {
        const el = svg();
        if (!el || (!event.ctrlKey && !event.metaKey)) return;
        event.preventDefault();
        const elRect = el.getBoundingClientRect();
        const px = event.clientX - (elRect.left - x);
        const py = event.clientY - (elRect.top - y);
        const next = Math.min(8, Math.max(0.2, scale * Math.exp(-event.deltaY * 0.0025)));
        x = px - (px - x) * (next / scale);
        y = py - (py - y) * (next / scale);
        scale = next;
        apply();
      }, { passive: false });
      entry.target.addEventListener("dblclick", () => entry.resetZoom?.());
      let drag: { x: number; y: number } | null = null;
      entry.target.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || !svg()) return;
        drag = { x: event.clientX, y: event.clientY };
        entry.target.setPointerCapture(event.pointerId);
        entry.target.classList.add("is-panning");
      });
      entry.target.addEventListener("pointermove", (event) => {
        if (!drag) return;
        x += event.clientX - drag.x;
        y += event.clientY - drag.y;
        drag = { x: event.clientX, y: event.clientY };
        apply();
      });
      const stop = () => { drag = null; entry.target.classList.remove("is-panning"); };
      entry.target.addEventListener("pointerup", stop);
      entry.target.addEventListener("pointercancel", stop);
    };
    targets.forEach((entry) => {
      entry.target.addEventListener("focus", () => { entry.near = true; schedule(entry); });
      enableZoom(entry);
      const header = entry.source.closest(".code-frame")?.querySelector(".code-header");
      const copy = header?.querySelector(".code-copy");
      if (!header || !copy) return;
      const actions = document.createElement("span");
      actions.className = "diagram-actions";
      const expand = document.createElement("button");
      expand.type = "button";
      expand.className = "code-copy";
      expand.setAttribute("aria-label", "View diagram fullscreen");
      expand.setAttribute("aria-haspopup", "dialog");
      expand.title = "View diagram fullscreen";
      expand.append(iconSvg(maximizeIcon));
      header.insertBefore(actions, copy);
      actions.append(expand, copy);
      inserted.push(actions);
      let dialog: HTMLDialogElement | undefined;
      expand.addEventListener("click", () => {
        if (!dialog) {
          dialog = document.createElement("dialog");
          dialog.className = "markdown-body diagram-fullscreen";
          dialog.setAttribute("aria-label", "Fullscreen Mermaid diagram");
          const bar = document.createElement("div");
          bar.className = "code-header";
          const title = document.createElement("span");
          title.className = "code-language";
          title.textContent = "Mermaid diagram";
          const close = document.createElement("button");
          close.type = "button";
          close.className = "code-copy";
          close.setAttribute("aria-label", "Close fullscreen diagram");
          close.title = "Close fullscreen diagram";
          close.autofocus = true;
          close.append(iconSvg(closeIcon));
          close.addEventListener("click", () => dialog?.close());
          bar.append(title, close);
          dialog.append(bar);
          dialog.addEventListener("close", () => {
            if (cancelled) return;
            entry.source.before(entry.target);
            entry.resetZoom?.();
            expand.focus({ preventScroll: true });
          });
          document.body.append(dialog);
        }
        dialog.append(entry.target);
        entry.resetZoom?.();
        dialog.showModal();
        entry.near = true;
        schedule(entry);
      });
      dispose.push(() => {
        if (dialog?.open) dialog.close();
        dialog?.remove();
      });
    });
    const onTheme = () => {
      const next = readTheme();
      const key = JSON.stringify(next);
      if (key === themeKey) return;
      palette = next;
      themeKey = key;
      generation += 1;
      targets.forEach(schedule);
    };
    const observer = new MutationObserver(onTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", onTheme);
    dispose.push(() => { observer.disconnect(); media.removeEventListener("change", onTheme); });
  }

  return () => {
    cancelled = true;
    dispose.forEach((cleanup) => cleanup());
    inserted.forEach((node) => node.remove());
  };
}

export function MarkdownEnhancer({ containerId, version }: { containerId: string; version: number }) {
  useEffect(() => {
    const container = document.getElementById(containerId);
    if (!container) return;
    return enhanceMarkdown(container);
  }, [containerId, version]);
  return null;
}
