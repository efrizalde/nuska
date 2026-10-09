import Link from "next/link";

export default function NotFound() {
  return (
    <main className="app-shell state-shell">
      <section className="glass-surface result-panel">
        <h1 className="text-2xl font-semibold">Paste not found</h1>
        <p>Check the URL. The paste may have expired or been deleted.</p>
        <p><Link href="/" className="button secondary">Write a new paste</Link></p>
      </section>
    </main>
  );
}
