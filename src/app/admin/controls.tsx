"use client";

import alertIcon from "@iconify-icons/tabler/alert-triangle";
import arrowLeftIcon from "@iconify-icons/tabler/arrow-left";
import arrowRightIcon from "@iconify-icons/tabler/arrow-right";
import checkIcon from "@iconify-icons/tabler/check";
import copyIcon from "@iconify-icons/tabler/copy";
import eyeIcon from "@iconify-icons/tabler/eye";
import eyeOffIcon from "@iconify-icons/tabler/eye-off";
import keyIcon from "@iconify-icons/tabler/key";
import loaderIcon from "@iconify-icons/tabler/loader-2";
import lockIcon from "@iconify-icons/tabler/lock";
import shieldLockIcon from "@iconify-icons/tabler/shield-lock";
import trashIcon from "@iconify-icons/tabler/trash";
import { Icon } from "@iconify/react/offline";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { removePaste, signIn } from "./actions";
import styles from "./admin.module.css";

const TUMBLER_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7] as const;
const DIAL_TICKS = Array.from({ length: 24 }, (_, index) => index * 15);

export function SubmitButton({ children, pendingLabel, className, icon }: {
  children: React.ReactNode;
  pendingLabel: string;
  className: string;
  icon?: "arrow" | "danger";
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} data-pending={pending || undefined}>
      {pending ? (
        <>
          <Icon icon={loaderIcon} className="action-icon is-spinning" width={18} height={18} aria-hidden="true" />
          <span>{pendingLabel}</span>
        </>
      ) : (
        <>
          <span>{children}</span>
          {icon === "arrow" && <Icon icon={arrowRightIcon} className={styles.buttonArrow} width={18} height={18} aria-hidden="true" />}
        </>
      )}
    </button>
  );
}

export function LoginVault({ enabled, status, message }: {
  enabled: boolean;
  status?: string;
  message?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [keyCount, setKeyCount] = useState(0);
  const [dialAngle, setDialAngle] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);

  const hasError = status === "incorrect" || status === "limited" || status === "unavailable";
  const engagedPins = Math.min(TUMBLER_SLOTS.length, keyCount);
  const vaultState = hasError && keyCount === 0
    ? "error"
    : focused || keyCount > 0
      ? "active"
      : "idle";

  const statusLabel = status === "incorrect" && keyCount === 0
    ? "Access denied · Key mismatch"
    : status === "limited"
      ? "Cooldown active · Locked"
      : status === "expired" && keyCount === 0
        ? "Session timed out · Re-authenticate"
        : keyCount > 0
          ? `Tumblers engaged · ${engagedPins}/8`
          : focused
            ? "Vault ready · Enter password"
            : "Vault sealed · Standby";

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty("--spot-x", `${x.toFixed(1)}%`);
    el.style.setProperty("--spot-y", `${y.toFixed(1)}%`);
  }

  function handlePasswordChange(event: React.ChangeEvent<HTMLInputElement>) {
    const value = event.target.value;
    setKeyCount(value.length);
    let angle = value.length * 27;
    for (let i = 0; i < Math.min(value.length, 16); i++) {
      angle += (value.charCodeAt(i) % 19) * (i % 2 === 0 ? 7 : -5);
    }
    setDialAngle(angle);
  }

  return (
    <div
      ref={cardRef}
      className={"glass-surface " + styles.loginCard}
      data-vault-state={vaultState}
      onPointerMove={handlePointerMove}
      style={{ "--dial-angle": `${dialAngle}deg` } as React.CSSProperties}
    >
      <header className={styles.loginIntro}>
        <div className={styles.vaultTopBar}>
          <span className={styles.vaultBadge}>
            <span className={styles.vaultPulse} aria-hidden="true" />
            {statusLabel}
          </span>
        </div>

        <div className={styles.astrolabeStage} aria-hidden="true">
          <div className={styles.astrolabeGlow} />
          <svg className={styles.archiveMark} viewBox="0 0 220 220" fill="none">
            <circle cx="110" cy="110" r="98" className={styles.ringOuter} />
            <circle cx="110" cy="110" r="84" className={styles.ringOrbit} />
            <g className={styles.dialTicks}>
              {DIAL_TICKS.map((deg) => (
                <line
                  key={deg}
                  x1="110"
                  y1="16"
                  x2="110"
                  y2={deg % 45 === 0 ? "26" : "21"}
                  transform={`rotate(${deg} 110 110)`}
                  className={deg % 45 === 0 ? styles.tickMajor : styles.tickMinor}
                />
              ))}
            </g>
            <g className={styles.dialTumblers}>
              <circle cx="110" cy="110" r="64" className={styles.ringInner} />
              {TUMBLER_SLOTS.map((slot) => {
                const active = slot < engagedPins;
                return (
                  <g key={slot} transform={`rotate(${slot * 45} 110 110)`}>
                    <rect
                      x="106"
                      y="39"
                      width="8"
                      height="14"
                      rx="4"
                      className={active ? styles.tumblerPinActive : styles.tumblerPin}
                    />
                  </g>
                );
              })}
            </g>
            <g className={styles.vaultCore}>
              <circle cx="110" cy="110" r="38" className={styles.coreDisc} />
              <path
                d="M95 103v-7a15 15 0 0 1 30 0v7"
                className={styles.coreShackle}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <rect x="89" y="103" width="42" height="32" rx="8" className={styles.coreBody} strokeWidth="2" />
              <circle cx="110" cy="116" r="4" className={styles.coreKeyhole} />
              <path d="M110 120v7" className={styles.coreKeyholeLine} strokeWidth="2.5" strokeLinecap="round" />
            </g>
          </svg>
        </div>

        <div className={styles.loginCopy}>
          <p className={styles.eyebrow}>Moderation deck</p>
          <h1>Nuska admin</h1>
          <p>Find and moderate published Markdown pastes.</p>
          <div className={styles.securityMeta} aria-hidden="true">
            <span>HttpOnly cookie</span>
            <span>60m session</span>
            <span>Rate limited</span>
          </div>
        </div>
      </header>

      <section className={styles.loginBody} aria-labelledby="sign-in-title">
        <div className={styles.loginBodyHeader}>
          <span className={styles.consoleIcon} aria-hidden="true">
            <Icon icon={shieldLockIcon} width={22} height={22} />
          </span>
          <div>
            <h2 id="sign-in-title">Sign in</h2>
            <p className={styles.consoleSub}>Enter the administrator password to unlock the paste index.</p>
          </div>
        </div>

        {enabled ? (
          <form action={signIn} className={styles.signIn}>
            <div className={styles.fieldRow}>
              <label htmlFor="admin-password">Admin password</label>
              <span className={styles.keyMeterLabel} aria-hidden="true">
                {keyCount > 0 ? `${keyCount} ${keyCount === 1 ? "char" : "chars"}` : "Required"}
              </span>
            </div>

            <div className={styles.passwordWrap} data-focused={focused || undefined} data-invalid={status === "incorrect" || undefined}>
              <span className={styles.inputIcon} aria-hidden="true">
                <Icon icon={keyIcon} width={18} height={18} />
              </span>
              <input
                id="admin-password"
                className={"field " + styles.passwordInput}
                type={visible ? "text" : "password"}
                name="password"
                placeholder="Enter admin password…"
                autoComplete="current-password"
                aria-invalid={status === "incorrect" || undefined}
                aria-describedby={message ? "sign-in-message" : undefined}
                maxLength={1024}
                required
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onChange={handlePasswordChange}
              />
              <button
                type="button"
                className={styles.visibilityToggle}
                aria-label={visible ? "Hide password" : "Show password"}
                title={visible ? "Hide password" : "Show password"}
                onClick={() => setVisible((prev) => !prev)}
              >
                <Icon icon={visible ? eyeOffIcon : eyeIcon} width={18} height={18} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.tumblerBar} aria-hidden="true">
              {TUMBLER_SLOTS.map((slot) => (
                <span
                  key={slot}
                  className={styles.tumblerSegment}
                  data-lit={slot < engagedPins || undefined}
                />
              ))}
            </div>

            {message && (
              <p className={styles.loginError} id="sign-in-message" role="alert">
                <Icon icon={alertIcon} width={17} height={17} aria-hidden="true" />
                <span>{message}</span>
              </p>
            )}

            <SubmitButton className={styles.primary} pendingLabel="Signing in…" icon="arrow">
              Sign in
            </SubmitButton>
          </form>
        ) : (
          <div className={styles.disabledBox}>
            <Icon icon={lockIcon} width={20} height={20} aria-hidden="true" />
            <p className={styles.subtle}>Admin sign-in is disabled.</p>
          </div>
        )}

        <footer className={styles.loginFooter}>
          <Link href="/admin/password" className={styles.backLink}>Forgot password?</Link>
          <Link href="/" className={styles.backLink}>
            <Icon icon={arrowLeftIcon} width={16} height={16} aria-hidden="true" />
            <span>Back to Nuska</span>
          </Link>
        </footer>
      </section>
    </div>
  );
}

export function SearchShortcut({ inputId }: { inputId: string }) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      const input = document.getElementById(inputId) as HTMLInputElement | null;
      if (input) {
        event.preventDefault();
        input.focus();
        input.select();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inputId]);
  return null;
}

export function CopySlugButton({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/${slug}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      className={styles.iconAction}
      data-copied={copied || undefined}
      aria-label={`Copy link for ${slug}`}
      title={copied ? "Copied link" : "Copy paste link"}
      onClick={() => void handleCopy()}
    >
      <Icon icon={copied ? checkIcon : copyIcon} width={17} height={17} aria-hidden="true" />
    </button>
  );
}

export function DeletePaste({ slug, title, createdAt, after, lookup }: {
  slug: string; title: string | null; createdAt: string; after?: string; lookup?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  return (
    <>
      <button
        type="button"
        className={styles.remove}
        aria-label={`Delete ${slug}`}
        title="Delete paste"
        onClick={() => dialog.current?.showModal()}
      >
        <Icon icon={trashIcon} width={17} height={17} aria-hidden="true" />
      </button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className={styles.dialogSurface}>
          <div className={styles.dialogHeader}>
            <span className={styles.dangerBadge} aria-hidden="true">
              <Icon icon={trashIcon} width={22} height={22} />
            </span>
            <div>
              <h2 id={titleId}>Delete this paste?</h2>
              <p className={styles.dialogSubtitle}>Permanent moderation removal</p>
            </div>
          </div>
          <p className={styles.deleteTarget}>
            <span>{title || "Untitled paste"}</span>
            <code>/{slug}</code>
          </p>
          <p id={descriptionId} className={styles.dialogWarning}>
            The paste and its raw link will stop working. This can’t be undone.
          </p>
          <form
            className={styles.dialogActions}
            action={async (form) => {
              try {
                await removePaste(form);
              } finally {
                dialog.current?.close();
              }
            }}
          >
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="createdAt" value={createdAt} />
            <input type="hidden" name="after" value={after} />
            <input type="hidden" name="lookup" value={lookup} />
            <button type="button" className={styles.secondary} autoFocus onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <SubmitButton className={styles.danger} pendingLabel="Deleting…" icon="danger">
              Delete permanently
            </SubmitButton>
          </form>
        </div>
      </dialog>
    </>
  );
}
