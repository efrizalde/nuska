import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { listAdminPastes } from "../../lib/admin/pastes";
import { adminEnabled, hasAdminSession } from "../../lib/admin/session";
import { signOut } from "./actions";
import { CopySlugButton, DeletePaste, LoginVault, SearchShortcut, SubmitButton } from "./controls";
import { adminUrl, parseAdminSlug } from "./location";
import styles from "./admin.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin",
  description: "Nuska administration",
  robots: { index: false, follow: false },
};

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });
const timeFormat = new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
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
      <LoginVault enabled={adminEnabled()} status={status} message={message} />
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

  const totalRows = page?.rows.length ?? 0;
  const expiredCount = page ? page.rows.filter((r) => r.expiresAt && r.expiresAt.getTime() <= page.readAt).length : 0;
  const activeCount = totalRows - expiredCount;
  const readTimeLabel = page ? `${timeFormat.format(new Date(page.readAt))} UTC` : "Live";

  return (
    <main className={"app-shell " + styles.workspace}>
      <SearchShortcut inputId="paste-slug" />

      <section className={"glass-surface " + styles.deck}>
        <header className={styles.workspaceHeading}>
          <div className={styles.headingIdentity}>
            <span className={styles.deckEmblem} aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 28 28" fill="none">
                <rect x="4" y="8" width="16" height="16" rx="3.5" stroke="currentColor" strokeWidth="1.75" opacity="0.45" />
                <rect x="8" y="4" width="16" height="16" rx="3.5" stroke="currentColor" strokeWidth="1.75" />
                <path d="M12 10h8M12 14h5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
              </svg>
            </span>
            <div>
              <div className={styles.headingTitleRow}>
                <h1>Paste library</h1>
                <span className={styles.sessionPill}>
                  <span className={styles.sessionDot} aria-hidden="true" />
                  Session active · {readTimeLabel}
                </span>
              </div>
              <p>Find, review, and remove published pastes.</p>
            </div>
          </div>

          <div className={styles.headingActions}>
            <Link href="/admin/password" className={styles.ghostButton}>Change password</Link>
            <Link href="/new" className={styles.ghostButton}>Write a paste</Link>
            <form action={signOut}>
              <SubmitButton className={styles.secondary} pendingLabel="Signing out…">Sign out</SubmitButton>
            </form>
          </div>
        </header>

        <div className={styles.statsStrip} aria-label="Index overview">
          <div className={styles.statCard}>
            <span className={styles.statLabel}>View mode</span>
            <strong className={styles.statValue}>
              {lookup ? "Slug lookup" : cursor ? "Paginated index" : "Full index"}
            </strong>
            <span className={styles.statHint}>
              {lookup ? `Target /${lookup}` : cursor ? `After /${cursor}` : "Starting from A to Z"}
            </span>
          </div>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>On this page</span>
            <strong className={styles.statValue}>
              {totalRows} {totalRows === 1 ? "paste" : "pastes"}
            </strong>
            <span className={styles.statHint}>
              {totalRows > 0 ? `${activeCount} active · ${expiredCount} expired` : "No records in view"}
            </span>
          </div>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>Index order</span>
            <strong className={styles.statValue}>Sorted by slug</strong>
            <span className={styles.statHint}>Up to 25 pastes per page</span>
          </div>
        </div>

        <section className={styles.ledger} aria-label="Published pastes">
          <div className={styles.toolbar}>
            <Form action="/admin" className={styles.search} role="search">
              <label htmlFor="paste-slug">Find a paste by slug</label>
              <div className={styles.searchControls}>
                <div className={styles.searchInputWrap} data-invalid={invalid || undefined}>
                  <span className={styles.slugPrefix} aria-hidden="true">/</span>
                  <input
                    key={search}
                    className={"field " + styles.searchInput}
                    type="search"
                    name="slug"
                    id="paste-slug"
                    placeholder="e.g. meeting-notes"
                    defaultValue={search}
                    maxLength={80}
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={invalid || undefined}
                  />
                  <kbd className={styles.searchKbd} aria-hidden="true" title="Press / to focus search">/</kbd>
                </div>
                <button className={styles.primary}>Find paste</button>
              </div>
            </Form>
            {(search || cursor) && (
              <Link href="/admin" className={styles.resetButton}>
                Browse all pastes
              </Link>
            )}
          </div>

          {notice && (
            <p role="status" className={styles.notice} data-error={status === "failed"}>
              {notice}
            </p>
          )}

          {invalid || !page || !page.rows.length ? (
            <div className={styles.empty} role="status">
              <div className={styles.emptyOrb} aria-hidden="true">
                <svg width="44" height="44" viewBox="0 0 44 44" fill="none">
                  <circle cx="22" cy="22" r="19" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 4" />
                  <circle cx="20" cy="20" r="8" stroke="currentColor" strokeWidth="1.75" />
                  <path d="m26 26 6 6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                </svg>
              </div>
              <h2>
                {invalid
                  ? "Check the slug"
                  : !page
                    ? "Could not load pastes"
                    : lookup
                      ? "No matching paste"
                      : cursor
                        ? "No more pastes"
                        : "No pastes yet"}
              </h2>
              <p>
                {invalid
                  ? "Enter the part after the slash, such as meeting-notes."
                  : !page
                    ? "Try loading this page again."
                    : lookup
                      ? "Check the slug or browse all pastes."
                      : cursor
                        ? "You’ve reached the end of the index."
                        : "Pastes will appear here after they’re published."}
              </p>
              {!page && !invalid && (
                <Link className={styles.secondary} href={adminUrl({ after: cursor, slug: lookup })}>
                  Try again
                </Link>
              )}
            </div>
          ) : (
            <table className={styles.table} role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col">Paste</th>
                  <th scope="col">Published</th>
                  <th scope="col">Expiry</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {page.rows.map(({ slug: rowSlug, title, createdAt, expiresAt }, index) => {
                  const expired = Boolean(expiresAt && expiresAt.getTime() <= page.readAt);
                  const name = title || "/" + rowSlug;
                  return (
                    <tr
                      key={rowSlug}
                      role="row"
                      style={{ "--row-index": index } as React.CSSProperties}
                      data-expired={expired || undefined}
                    >
                      <th scope="row" className={styles.paste}>
                        <div className={styles.pasteCell}>
                          <span className={styles.docBadge} data-expired={expired || undefined} aria-hidden="true">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M14 3v4a1 1 0 0 0 1 1h4" />
                              <path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z" />
                              <path d="M9 13h6M9 17h4" />
                            </svg>
                          </span>
                          <div className={styles.pasteMeta}>
                            {expired ? (
                              <span className={styles.pasteTitleExpired}>{name}</span>
                            ) : (
                              <Link href={"/" + rowSlug} prefetch={false} className={styles.pasteLink}>
                                {name}
                              </Link>
                            )}
                            {title && <code>/{rowSlug}</code>}
                          </div>
                        </div>
                      </th>
                      <td className={styles.published}>
                        <span className={styles.datePill}>
                          <span className={styles.mobileLabel}>Published </span>
                          <time dateTime={createdAt.toISOString()}>{dateFormat.format(createdAt)}</time>
                        </span>
                      </td>
                      <td className={styles.expiry} data-expired={expired}>
                        <span className={styles.statusBadge} data-state={expired ? "expired" : expiresAt ? "scheduled" : "permanent"}>
                          <span className={styles.statusDot} aria-hidden="true" />
                          {expiresAt ? (
                            <>
                              <span>{expired ? "Expired " : <span className={styles.mobileLabel}>Expires </span>}</span>
                              <time dateTime={expiresAt.toISOString()}>{dateFormat.format(expiresAt)}</time>
                            </>
                          ) : (
                            "Never expires"
                          )}
                        </span>
                      </td>
                      <td className={styles.actions}>
                        <div className={styles.actionGroup}>
                          {!expired && <CopySlugButton slug={rowSlug} />}
                          <DeletePaste
                            slug={rowSlug}
                            title={title}
                            createdAt={createdAt.toISOString()}
                            after={cursor}
                            lookup={lookup}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {page && !lookup && (
            <footer className={styles.pagination}>
              <p>
                {page.rows.length} {page.rows.length === 1 ? "paste" : "pastes"} on this page · Sorted by slug
              </p>
              {page.next && (
                <Link className={styles.secondary} href={adminUrl({ after: page.next })}>
                  Next page
                </Link>
              )}
            </footer>
          )}
        </section>
      </section>
    </main>
  );
}
