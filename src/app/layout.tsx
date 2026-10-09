import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "../components/site-header";
import "katex/dist/katex.min.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
  title: { default: "Nuska · Anonymous Markdown publishing", template: "%s · Nuska" },
  description: "Publish Markdown without an account. Share an unlisted link with tables, highlighted code, math, and Mermaid diagrams. Keep an edit key to make changes later.",
  openGraph: {
    title: "Nuska · Anonymous Markdown publishing",
    description: "Publish Markdown without an account. Share the link and keep your edit key to make changes later.",
    type: "website",
    siteName: "Nuska",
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
