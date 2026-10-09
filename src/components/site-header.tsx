"use client";

import desktopIcon from "@iconify-icons/tabler/device-desktop";
import moonIcon from "@iconify-icons/tabler/moon";
import sunIcon from "@iconify-icons/tabler/sun";
import { Icon } from "@iconify/react/offline";
import Link from "next/link";
import { useEffect, useState } from "react";

const themes = [
  { value: "system", label: "System", icon: desktopIcon },
  { value: "light", label: "Light", icon: sunIcon },
  { value: "dark", label: "Dark", icon: moonIcon },
] as const;
type Theme = (typeof themes)[number]["value"];

function resolve(choice: Theme): "light" | "dark" {
  return choice === "system"
    ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    : choice;
}

export function SiteHeader() {
  const [themeIndex, setThemeIndex] = useState(0);
  const theme = themes[themeIndex]!;

  useEffect(() => {
    const saved = (window.localStorage.getItem("nuska:theme") ?? "system") as Theme;
    const index = themes.findIndex((item) => item.value === saved);
    if (index >= 0) queueMicrotask(() => setThemeIndex(index));
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => {
      if ((window.localStorage.getItem("nuska:theme") ?? "system") === "system") {
        document.documentElement.dataset.theme = media.matches ? "dark" : "light";
      }
    };
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  return (
    <header className="site-header">
      <Link href="/" className="wordmark" aria-label="Nuska home">nuska<span>.</span></Link>
      <div className="site-tools">
        <span className="site-caption">Write Markdown. Share the link.</span>
        <div className="theme-switcher" role="group" aria-label="Color theme" data-theme={theme.value}>
          <span className="theme-selection" aria-hidden="true" />
          {themes.map((item, index) => (
            <button
              key={item.value}
              type="button"
              className="theme-option"
              aria-label={`${item.label} theme`}
              aria-pressed={index === themeIndex}
              title={`${item.label} theme`}
              onClick={() => {
                try { window.localStorage.setItem("nuska:theme", item.value); } catch { /* ignore */ }
                document.documentElement.dataset.theme = resolve(item.value);
                setThemeIndex(index);
              }}
            >
              <Icon icon={item.icon} width={22} height={22} focusable="false" aria-hidden="true" />
            </button>
          ))}
        </div>
        <span className="sr-only" role="status" aria-atomic="true">Color theme: {theme.label}</span>
      </div>
    </header>
  );
}
