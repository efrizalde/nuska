"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="app-shell state-shell">
      <section className="glass-surface result-panel">
        <h1 className="text-2xl font-semibold">This page couldn&apos;t load</h1>
        <p>We couldn&apos;t load this page. Try again, or come back later if the problem continues.</p>
        <p><button type="button" className="button secondary" onClick={reset}>Try again</button></p>
      </section>
    </main>
  );
}
