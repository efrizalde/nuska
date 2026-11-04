import type { Metadata } from "next";
import Link from "next/link";
import { hasAdminSession } from "../../../lib/admin/session";
import { PasswordWizard } from "./wizard";
import styles from "../admin.module.css";
import wizardStyles from "./password.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin password", robots: { index: false, follow: false } };

export default async function AdminPasswordPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const signedIn = await hasAdminSession();
  return (
    <main className={"app-shell " + styles.workspace}>
      <section className={"glass-surface " + wizardStyles.panel}>
        <Link href="/admin" className={styles.backLink}>← Back to admin</Link>
        {status === "updated" && !signedIn ? (
          <>
            <h1>Password updated</h1>
            <p>All admin sessions have been signed out. Sign in with your new password.</p>
            <Link href="/admin" className={styles.primary}>Go to sign in</Link>
          </>
        ) : signedIn ? <PasswordWizard /> : (
          <>
            <h1>Reset your admin password</h1>
            <p>If you can’t sign in, replace the <code>ADMIN_PASSWORD</code> environment variable in your Vercel project with a new random password of at least 32 bytes, then redeploy the production deployment.</p>
            <p>Use that new password to sign in. Changing the environment variable invalidates existing admin sessions and resets any password set in the app.</p>
            <a className={styles.secondary} href="https://vercel.com/dashboard">Open Vercel dashboard</a>
          </>
        )}
      </section>
    </main>
  );
}
