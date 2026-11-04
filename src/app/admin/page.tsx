import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { listAdminPastes } from "../../lib/admin/pastes";
import { adminEnabled, hasAdminSession } from "../../lib/admin/session";
import { signIn, signOut } from "./actions";
import { DeletePaste, SubmitButton } from "./controls";
import { adminUrl, parseAdminSlug } from "./location";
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

function Login({ status }: { status?: string }) {
  const message = loginMessages.get(status ?? "");
  return (
    <main className={"app-shell " + styles.loginShell}>
      <div className={styles.loginCard}>
        <header className={styles.loginIntro}>
          <svg className={styles.archiveMark} width="100" height="80" viewBox="0 0 100 80" fill="none" aria-hidden="true">
            <path d="M19 24v47h52M27 15v48h53M36 6h53v49H36z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="m52 17-4 17m12-17-4 17m-10-11h17m-19 6h17m-14 14h31" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <div>
            <h1>Nuska admin</h1>
            <p>Find and moderate published Markdown pastes.</p>
          </div>
        </header>
        <section className={styles.loginBody} aria-labelledby="sign-in-title">
          <h2 id="sign-in-title">Sign in</h2>
          {adminEnabled() ? (
            <form action={signIn} className={styles.signIn}>
              <label htmlFor="admin-password">Admin password</label>
              <input id="admin-password" className="field" type="password" name="password" autoComplete="current-password"
                aria-invalid={status === "incorrect" || undefined} aria-describedby={message ? "sign-in-message" : undefined}
                maxLength={1024} required />
              {message && <p className={styles.loginError} id="sign-in-message" role="alert">{message}</p>}
              <SubmitButton className={styles.primary} pendingLabel="Signing in…">Sign in</SubmitButton>
            </form>
          ) : <p className={styles.subtle}>Admin sign-in is disabled.</p>}
          <Link href="/" className={styles.backLink}>Back to Nuska</Link>
        </section>
      </div>
    </main>
  );
}

export default async function AdminPage({ searchParams }: {
  searchParams: Promise<{ status?: string; after?: string; slug?: string }>;
}) {
  const { status, after, slug } = await searchParams;
  if (!(await hasAdminSession())) return <Login status={status} />;
  const search = typeof slug === "string" ? slug.trim().slice(0, 80) : "";
  const lookup = parseAdminSlug(slug);
  const invalid = Boolean(search && !lookup);
  const cursor = !search ? parseAdminSlug(after) : undefined;
  const page = invalid ? null : await listAdminPastes({ after: cursor, slug: lookup }).catch(() => null);
  const notice = status === "deleted" ? "Paste deleted." : status === "failed" ? "Could not delete the paste. Refresh the list and try again." : null;

  return (
    <main className={"app-shell " + styles.workspace}>
      <header className={styles.workspaceHeading}>
        <div>
          <h1>Paste library</h1>
          <p>Find, review, and remove published pastes.</p>
        </div>
        <form action={signOut}>
          <SubmitButton className={styles.secondary} pendingLabel="Signing out…">Sign out</SubmitButton>
        </form>
      </header>

      <section className={styles.ledger} aria-label="Published pastes">
        <div className={styles.toolbar}>
          <Form action="/admin" className={styles.search} role="search">
            <label htmlFor="paste-slug">Find a paste by slug</label>
            <div className={styles.searchControls}>
              <input key={search} className="field" type="search" name="slug" id="paste-slug" placeholder="e.g. meeting-notes"
                defaultValue={search} maxLength={80} autoComplete="off" spellCheck={false} aria-invalid={invalid || undefined} />
              <button className={styles.primary}>Find paste</button>
            </div>
          </Form>
          {(search || cursor) && <Link href="/admin" className={styles.backLink}>Browse all pastes</Link>}
        </div>
        {notice && <p role="status" className={styles.notice} data-error={status === "failed"}>{notice}</p>}
        {invalid || !page || !page.rows.length ? (
          <div className={styles.empty} role="status">
            <h2>{invalid ? "Check the slug" : !page ? "Could not load pastes" : lookup ? "No matching paste" : cursor ? "No more pastes" : "No pastes yet"}</h2>
            <p>{invalid ? "Enter the part after the slash, such as meeting-notes."
              : !page ? "Try loading this page again."
              : lookup ? "Check the slug or browse all pastes."
              : cursor ? "You’ve reached the end of the index."
              : "Pastes will appear here after they’re published."}</p>
            {!page && !invalid && <Link className={styles.secondary} href={adminUrl({ after: cursor, slug: lookup })}>Try again</Link>}
          </div>
        ) : (
          <table className={styles.table} role="table">
            <thead role="rowgroup">
              <tr role="row"><th scope="col">Paste</th><th scope="col">Published</th><th scope="col">Expiry</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody role="rowgroup">
              {page.rows.map(({ slug, title, createdAt, expiresAt }) => {
                const expired = expiresAt && expiresAt.getTime() <= page.readAt;
                const name = title || "/" + slug;
                return (
                  <tr key={slug} role="row">
                    <th scope="row" className={styles.paste}>
                      {expired ? name : <Link href={"/" + slug} prefetch={false}>{name}</Link>}
                      {title && <code>/{slug}</code>}
                    </th>
                    <td className={styles.published}>
                      <span className={styles.mobileLabel}>Published </span>
                      <time dateTime={createdAt.toISOString()}>{dateFormat.format(createdAt)}</time>
                    </td>
                    <td className={styles.expiry} data-expired={Boolean(expired)}>
                      {expiresAt ? <><span>{expired ? "Expired " : <span className={styles.mobileLabel}>Expires </span>}</span><time dateTime={expiresAt.toISOString()}>{dateFormat.format(expiresAt)}</time></> : "Never expires"}
                    </td>
                    <td className={styles.actions}>
                      <DeletePaste slug={slug} title={title} createdAt={createdAt.toISOString()} after={cursor} lookup={lookup} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {page && !lookup && (
          <footer className={styles.pagination}>
            <p>{page.rows.length} {page.rows.length === 1 ? "paste" : "pastes"} on this page · Sorted by slug</p>
            {page.next && <Link className={styles.secondary} href={adminUrl({ after: page.next })}>Next page</Link>}
          </footer>
        )}
      </section>
    </main>
  );
}
