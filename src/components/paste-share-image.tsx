export function PasteShareImage({ title, excerpt, slug }: { title: string; excerpt: string; slug: string }) {
  const titleCharacters = Array.from(title);
  const excerptCharacters = Array.from(excerpt);
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", padding: "56px 80px", background: "#e4efec", color: "#203b37" }}>
      <div style={{ display: "flex", fontSize: 38, color: "#196457", marginBottom: 38, flexShrink: 0 }}>nuska.</div>
      <div style={{ display: "flex", fontSize: 48, fontWeight: 700, lineHeight: 1.15, wordBreak: "break-all", flexShrink: 0 }}>
        {`${titleCharacters.slice(0, 60).join("")}${titleCharacters.length > 60 ? "..." : ""}`}
      </div>
      <div style={{ display: "flex", marginTop: 28, fontSize: 28, lineHeight: 1.4, color: "#425e56", wordBreak: "break-all", flexShrink: 0 }}>
        {`${excerptCharacters.slice(0, 120).join("")}${excerptCharacters.length > 120 ? "..." : ""}`}
      </div>
      <div style={{ display: "flex", marginTop: "auto", paddingTop: 24, fontSize: 22, color: "#425e56" }}>/{slug}</div>
    </div>
  );
}
