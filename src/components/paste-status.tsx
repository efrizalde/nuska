"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { timeLeft } from "../lib/time-left";
import { ActionIcon } from "./action-icon";

const HOUR = 60 * 60 * 1000;
const RECHECK_MS = 30_000;

function everySecond(onChange: () => void) {
  const timer = setInterval(onChange, 1000);
  return () => clearInterval(timer);
}
const never = () => () => {};

/** Matches the server's UTC markup while hydrating, then switches to the reader's time zone. */
function useDateText(value: number | null): string {
  const hydrating = useSyncExternalStore(never, () => false, () => true);
  if (value === null) return "";
  const text = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", ...(hydrating && { timeZone: "UTC" }) }).format(value);
  return hydrating ? `${text} UTC` : text;
}

export function PasteStatus({ expiresAt, updatedAt, renderedAt }: { expiresAt: number | null; updatedAt: number; renderedAt: number }) {
  const router = useRouter();
  const now = useSyncExternalStore(everySecond, () => Math.floor(Date.now() / 1000) * 1000, () => renderedAt);
  const left = expiresAt === null ? null : timeLeft(expiresAt - now);
  const expired = expiresAt !== null && left === null;
  const expiryDate = useDateText(expiresAt);
  const updatedDate = useDateText(updatedAt);

  // The server decides when a paste has expired. Keep asking in case this device's clock is ahead.
  useEffect(() => {
    if (!expired) return;
    router.refresh();
    const timer = setInterval(() => router.refresh(), RECHECK_MS);
    return () => clearInterval(timer);
  }, [expired, router]);

  return (
    <div className="reader-status">
      <p className="reader-expiry" data-soon={(expiresAt !== null && expiresAt - now <= HOUR) || undefined}>
        <ActionIcon name={expiresAt === null ? "infinity" : "expiry"} />
        {expiresAt === null ? "Never expires" : (
          <time dateTime={new Date(expiresAt).toISOString()} title={`Expires ${expiryDate}`}>
            {left === null ? "Expiring now" : `Expires in ${left}`}
          </time>
        )}
      </p>
      <p className="reader-updated">Updated <time dateTime={new Date(updatedAt).toISOString()}>{updatedDate}</time></p>
    </div>
  );
}
