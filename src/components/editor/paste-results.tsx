"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { forgetPaste, rememberPaste } from "../../lib/local";
import { ActionIcon } from "../action-icon";

export function PublishedResult({ paste, title, notice, onCopy, onNew }: {
  paste: { slug: string; url: string; editKey: string };
  title: string;
  notice: string;
  onCopy: (value: string, label: string) => void;
  onNew: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);

  return (
    <section className="glass-surface published-result" aria-label="Publishing result">
      <header className="result-heading">
        <span className="result-symbol" aria-hidden="true"><ActionIcon name="check" /></span>
        <div><h1 ref={heading} tabIndex={-1}>Your paste is published</h1><p>Ready to share. Keep your edit key before you leave.</p></div>
      </header>
      <dl className="result-fields">
        <div className="result-share">
          <dt>Share your paste</dt>
          <dd>
            <p className="result-description">Anyone with this link can read it.</p>
            <a className="result-url" href={`/${paste.slug}`}>{paste.url}</a>
            <div className="result-share-actions">
              <button className="button primary" type="button" onClick={() => onCopy(paste.url, "URL")}><ActionIcon name="copy" />Copy URL</button>
              <Link className="button secondary" href={`/${paste.slug}`}><ActionIcon name="view" />Open paste</Link>
            </div>
          </dd>
        </div>
        <div className="result-key">
          <dt>Keep your edit key <span>Shown once</span></dt>
          <dd>
            <code>{paste.editKey}</code>
            <button className="button secondary" type="button" onClick={() => onCopy(paste.editKey, "Edit key")}><ActionIcon name="copy" />Copy edit key</button>
            <p className="result-key-help">Save it somewhere safe, like a password manager. Without this key, you can&apos;t edit or delete your paste. We can&apos;t recover it.</p>
            <label className="remember-key">
              <input type="checkbox" onChange={(event) => event.target.checked ? rememberPaste({ slug: paste.slug, title, editKey: paste.editKey }) : forgetPaste(paste.slug)} />
              <span><strong>Save the edit key in this browser</strong><span>Anyone using this browser profile can access it. Clearing site data removes it. Keep a separate copy too.</span></span>
            </label>
          </dd>
        </div>
      </dl>
      <footer className="result-footer">
        <p className="result-feedback" role="status">{notice}</p>
        <nav className="result-actions" aria-label="Published paste">
          <Link className="button secondary" href={`/${paste.slug}/edit`}><ActionIcon name="edit" />Edit paste</Link>
          <button className="button secondary" type="button" onClick={onNew}><ActionIcon name="create" />New paste</button>
        </nav>
      </footer>
    </section>
  );
}

export function DeletedResult({ slug }: { slug: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);

  return (
    <section className="glass-surface deleted-result" aria-label="Deletion result">
      <span className="result-symbol" aria-hidden="true"><ActionIcon name="delete" /></span>
      <h1 ref={heading} tabIndex={-1}>Paste deleted</h1>
      <p>This paste has been permanently deleted. Its link no longer works.</p>
      <code className="deleted-slug">/{slug}</code>
      <nav className="result-actions" aria-label="After deleting">
        <Link className="button primary" href="/new"><ActionIcon name="create" />Write a new paste</Link>
        <Link className="button secondary" href="/mine"><ActionIcon name="view" />My pastes</Link>
      </nav>
    </section>
  );
}
