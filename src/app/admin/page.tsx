import type { Metadata } from "next";
import Link from "next/link";
import { listAdminPastes } from "../../lib/admin/pastes";
import { adminEnabled, hasAdminSession } from "../../lib/admin/session";
import { validateSlug } from "../../lib/pastes/validation";
import { removePaste, signIn, signOut } from "./actions";
import styles from "./admin.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin",
  description: "Nuska administration",
  robots: { index: false, follow: false },
};

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });
const loginMessages = new Map([
  ["incorrect", "Incorrect password."],
  ["limited", "Too many sign-in attempts. Try again in 15 minutes."],
  ["unavailable", "Sign-in is temporarily unavailable. Try again later."],
  ["expired", "Your session expired. Sign in again."],
]);

export default async function AdminPage({ searchParams }: {
  searchParams: Promise<{ status?: string; after?: string }>;
}) {
  const { status, after } = await searchParams;
  const signedIn = await hasAdminSession();
  let cursor: string | undefined;
  if (typeof after === "string") {
    try { cursor = validateSlug(after); } catch { /* Invalid cursors start at the first page. */ }
  }
  const page = signedIn ? await listAdminPastes(cursor).catch(() => null) : null;
  const message = signedIn
    ? status === "deleted" ? "Paste deleted." : status === "failed" ? "The paste could not be deleted. Refresh the list and try again." : null
    : loginMessages.get(status ?? "");

  return (
    <main className={`app-shell mine-shell ${signedIn ? "" : styles.login}`}>
      <section className="glass-surface mine-panel" aria-labelledby="admin-title">
        <header className="mine-heading">
          <div>
            <h1 id="admin-title">{signedIn ? "Manage pastes" : "Admin sign-in"}</h1>
            <p>{signedIn ? "Review and remove published pastes." : "Sign in to manage published pastes."}</p>
          </div>
          {signedIn && <form action={signOut}><button className="button secondary">Sign out</button></form>}
        </header>
        {message && <p className={`mine-feedback ${status === "deleted" ? "" : "message error-message"}`} role="status">{message}</p>}
        {!signedIn ? (
          adminEnabled() ? (
            <form action={signIn} className={styles.signIn}>
              <label htmlFor="admin-password">Admin password</label>
              <input id="admin-password" className="field" type="password" name="password" autoComplete="current-password" maxLength={1024} required />
              <button className="button primary">Sign in</button>
            </form>
          ) : <p className="mine-feedback">Admin sign-in is disabled.</p>
        ) : !page ? (
          <p className="mine-feedback" role="status">Could not load pastes. Refresh this page to try again.</p>
        ) : (
          <>
            {page.rows.length ? <ul className="mine-list">
              {page.rows.map(({ slug, title, createdAt, expiresAt }) => {
                const expired = expiresAt && expiresAt.getTime() <= page.readAt;
                return (
                  <li key={slug} className={styles.row}>
                    <div className="mine-row-main">
                      <h3>{expired ? title || slug : <Link href={`/${slug}`} prefetch={false}>{title || slug}</Link>}</h3>
                      <span className="mine-path">/{slug}</span>
                      <p className="mine-meta">
                        <span>Published {dateFormat.format(createdAt)}</span>
                        <span>{expiresAt ? `${expired ? "Expired" : "Expires"} ${dateFormat.format(expiresAt)}` : "Never expires"}</span>
                      </p>
                    </div>
                    <details className={styles.remove}>
                      <summary className="button secondary" aria-label={`Delete ${slug}`}>Delete</summary>
                      <form action={removePaste}>
                        <input type="hidden" name="slug" value={slug} />
                        <input type="hidden" name="createdAt" value={createdAt.toISOString()} />
                        <p>This permanently deletes /{slug}.</p>
                        <button className="button danger">Delete permanently</button>
                      </form>
                    </details>
                  </li>
                );
              })}
            </ul> : <p className="mine-feedback">{cursor ? "No more pastes." : "No pastes yet."}</p>}
            {(cursor || page.next) && (
              <nav className={styles.pagination} aria-label="Paste pages">
                {cursor && <Link className="button secondary" href="/admin">First page</Link>}
                {page.next && <Link className="button secondary" href={`/admin?after=${encodeURIComponent(page.next)}`}>Next page</Link>}
              </nav>
            )}
          </>
        )}
      </section>
    </main>
  );
}
