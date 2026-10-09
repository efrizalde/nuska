"use client";

import { useState } from "react";
import { ActionIcon } from "./action-icon";

export function CopyUrl() {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <button
      type="button"
      aria-label={state === "copied" ? "Link copied" : state === "failed" ? "Couldn't copy the link. Try again." : "Copy link"}
      title={state === "copied" ? "Link copied" : state === "failed" ? "Couldn't copy the link. Try again." : "Copy link"}
      data-state={state}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href);
          setState("copied");
        } catch {
          setState("failed");
        }
        setTimeout(() => setState("idle"), 1600);
      }}
    >
      <ActionIcon name={state === "copied" ? "check" : "copy"} />
    </button>
  );
}
