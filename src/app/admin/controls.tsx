"use client";

import { useId, useRef } from "react";
import { useFormStatus } from "react-dom";
import { ActionIcon } from "../../components/action-icon";
import { removePaste } from "./actions";
import styles from "./admin.module.css";

export function SubmitButton({ children, pendingLabel, className }: {
  children: React.ReactNode;
  pendingLabel: string;
  className: string;
}) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} disabled={pending}>{pending ? pendingLabel : children}</button>;
}

export function DeletePaste({ slug, title, createdAt, after, lookup }: {
  slug: string; title: string | null; createdAt: string; after?: string; lookup?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  return (
    <>
      <button type="button" className={styles.remove} aria-label={`Delete ${slug}`} title="Delete paste" onClick={() => dialog.current?.showModal()}>
        <ActionIcon name="delete" />
      </button>
      <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId} aria-describedby={descriptionId}>
        <h2 id={titleId}>Delete this paste?</h2>
        <p className={styles.deleteTarget}>{title || "Untitled paste"} <code>/{slug}</code></p>
        <p id={descriptionId}>The paste and its raw link will stop working. This can’t be undone.</p>
        <form className={styles.dialogActions} action={async (form) => {
          try { await removePaste(form); } finally { dialog.current?.close(); }
        }}>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="createdAt" value={createdAt} />
          <input type="hidden" name="after" value={after} />
          <input type="hidden" name="lookup" value={lookup} />
          <button type="button" className={styles.secondary} autoFocus onClick={() => dialog.current?.close()}>Cancel</button>
          <SubmitButton className={styles.danger} pendingLabel="Deleting…">Delete permanently</SubmitButton>
        </form>
      </dialog>
    </>
  );
}
