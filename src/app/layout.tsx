import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "../components/site-header";
import { shareImage } from "../lib/metadata";
import { configuredUrl } from "../lib/site-url";
import "katex/dist/katex.min.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(new URL(configuredUrl() || "http://localhost:3000").origin),
  title: { default: "Nuska | Publish and share Markdown", template: "%s · Nuska" },
  description: "Publish Markdown as an unlisted page with highlighted code, tables, math, and Mermaid diagrams. No account needed.",
  openGraph: {
    title: "Nuska | Publish and share Markdown",
    description: "Publish Markdown as an unlisted page with highlighted code, tables, math, and Mermaid diagrams. No account needed.",
    type: "website",
    siteName: "Nuska",
    images: [shareImage],
  },
  twitter: {
    card: "summary_large_image",
    images: [shareImage],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: `try{var c=localStorage.getItem("nuska:theme")||"system";document.documentElement.dataset.theme=c==="system"?(matchMedia("(prefers-color-scheme:dark)").matches?"dark":"light"):c}catch(e){}` }} />
        <SiteHeader />
        {children}
        <footer className="site-footer">
          <nav className="footer-nav" aria-label="Footer">
            <Link href="/about">About</Link><span aria-hidden="true">|</span>
            <Link href="/new">Write</Link><span aria-hidden="true">|</span>
            <Link href="/mine">My pastes</Link>
          </nav>
          <span className="footer-copyright">© {new Date().getFullYear()} efri.day</span>
        </footer>
      </body>
    </html>
  );
}
