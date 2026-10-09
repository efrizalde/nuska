"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ActionIcon } from "./action-icon";
import { forgetPaste, listSaved, type SavedPaste } from "../lib/local";

const states = { ready: "Available", expired: "Expired", unavailable: "Not available", error: "Couldn't check" };
type Row = SavedPaste & { state: keyof typeof states };

export function MinePage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = listSaved();
      const resolved: Row[] = [];
      for (const item of saved) {
        try {
          const response = await fetch(`/api/pastes/${item.slug}`);
          if (cancelled) return;
          if (response.status === 404 || response.status === 410) {
            resolved.push({ ...item, state: response.status === 410 ? "expired" : "unavailable" });
            continue;
          }
          if (!response.ok) throw new Error();
          const body = await response.json();
          resolved.push({ ...item, title: typeof body.title === "string" ? body.title : null, state: "ready" });
        } catch {
          if (!cancelled) resolved.push({ ...item, state: "error" });
        }
      }
      if (!cancelled) setRows(resolved);
    })();
    return () => { cancelled = true; };
  }, [retry]);

  async function copyKey(row: Row) {
    try {
      await navigator.clipboard.writeText(row.editKey);
      setCopied(row.slug);
      setNotice("Edit key copied.");
    } catch {
      setCopied(null);
      setNotice("Couldn't copy the edit key. Try again.");
    }
  }

  function forget(slug: string) {
    if (!window.confirm("Remove this paste from this browser? Its saved edit key will be forgotten, but the published paste won't be deleted. Keep a copy of the key if you need to edit it later.")) return;
    forgetPaste(slug);
    setRows((current) => current?.filter((row) => row.slug !== slug) ?? current);
    if (copied === slug) { setCopied(null); setNotice(""); }
  }

  return (
    <main className="app-shell mine-shell">
      <section className="glass-surface mine-panel" aria-labelledby="mine-title">
        <header className="mine-heading">
          <div>
            <h1 id="mine-title">My pastes</h1>
            <p>Saved links and edit keys in this browser.</p>
          </div>
          <Link className="button primary" href="/new"><ActionIcon name="create" />Write a paste</Link>
        </header>

        {notice && <p className={copied ? "sr-only" : "message error-message mine-feedback"} role="status">{notice}</p>}
        {rows?.some((row) => row.state === "error") && (
          <div className="mine-check-error" role="status">
            <p>Some pastes couldn&apos;t be checked. Your saved keys are still here.</p>
            <button type="button" className="button secondary" aria-label="Retry checking pastes" onClick={() => { setRows(null); setRetry((value) => value + 1); }}><ActionIcon name="retry" />Retry</button>
          </div>
        )}

        {rows === null ? <div className="mine-loading" role="status"><ActionIcon name="loading" /><p>Checking your saved pastes…</p></div>
          : rows.length === 0 ? (
            <div className="mine-empty">
              <span className="mine-empty-icon"><ActionIcon name="source" /></span>
              <h2>No saved pastes yet</h2>
              <p>After publishing, choose <strong>Save the edit key in this browser</strong> to keep the paste here for later.</p>
              <p className="mine-empty-note">Pastes saved in another browser won&apos;t appear here.</p>
            </div>
          ) : (
            <div className="mine-library">
              <div className="mine-library-heading"><h2>Saved pastes</h2><span className="mine-library-count">{rows.length} saved</span></div>
              <ul className="mine-list">
                {rows.map((row) => {
                  const available = row.state === "ready" || row.state === "error";
                  return (
                    <li key={row.slug} className="mine-row">
                      <span className="mine-document-icon"><ActionIcon name="source" /></span>
                      <div className="mine-row-main">
                        <h3>{available ? <Link href={`/${row.slug}`}>{row.title || row.slug}</Link> : row.title || row.slug}</h3>
                        <span className="mine-path">/{row.slug}</span>
                        <div className="mine-meta">
                          <span className="mine-state" data-state={row.state}>{states[row.state]}</span>
                          <span>Saved <time dateTime={row.savedAt}>{new Date(row.savedAt).toLocaleDateString("en-US", { dateStyle: "medium" })}</time></span>
                        </div>
                      </div>
                      <div className="mine-row-actions">
                        {available ? <Link href={`/${row.slug}/edit`} className="button secondary" aria-label={`Edit ${row.slug}`}><ActionIcon name="edit" />Edit</Link> : <span className="mine-unavailable-action">Not editable</span>}
                        <button type="button" className="button secondary mine-copy" data-copied={copied === row.slug || undefined} onClick={() => void copyKey(row)} aria-label={`Copy edit key for ${row.slug}`}><ActionIcon name={copied === row.slug ? "check" : "copy"} />{copied === row.slug ? "Copied" : "Copy key"}</button>
                        <button type="button" className="button secondary mine-remove" onClick={() => forget(row.slug)} aria-label={`Remove ${row.slug} from this list and forget its saved key`} title="Remove from this browser"><ActionIcon name="delete" /></button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

        <details className="mine-storage">
          <summary>About saved keys</summary>
          <div>
            <p>These keys stay in this browser profile. They don&apos;t sync to other browsers or devices, and clearing site data removes them. Anyone using this profile can access them, so keep a separate copy somewhere safe.</p>
            <p>Remove forgets the local key and takes the paste out of this list. It doesn&apos;t delete the published paste. To delete a paste, open Edit and use Delete paste.</p>
          </div>
        </details>
      </section>
    </main>
  );
}
