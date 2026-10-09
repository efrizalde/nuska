import { PasteEditor } from "../components/editor/paste-editor";

export const metadata = { title: "Anonymous Markdown publishing" };

export default function Home() {
  return (
    <main className="app-shell create-shell" aria-label="Create a paste">
      <PasteEditor mode="create" turnstileSiteKey={process.env.TURNSTILE_SITE_KEY || undefined} />
    </main>
  );
}
