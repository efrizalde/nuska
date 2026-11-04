"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { updatePassword } from "../actions";
import { SubmitButton } from "../controls";
import styles from "../admin.module.css";
import wizardStyles from "./password.module.css";

const messages: Record<string, string> = {
  invalid: "Use at least 32 bytes and no more than 1,024 bytes.",
  mismatch: "The new passwords don’t match.",
  incorrect: "The current password is incorrect.",
  changed: "The password changed in another session. Sign in and try again.",
  expired: "Your session expired. Sign in and try again.",
  limited: "Too many attempts. Try again in 15 minutes.",
  unavailable: "Could not update the password. Try again later.",
};

export function PasswordWizard() {
  const [step, setStep] = useState(1);
  const [state, action] = useActionState(updatePassword, "");
  if (state === "ok") return (
    <div className={wizardStyles.content} role="status">
      <h1>Password updated</h1>
      <p>All admin sessions have been signed out. Sign in with your new password.</p>
      <Link href="/admin" className={styles.primary}>Go to sign in</Link>
    </div>
  );
  return (
    <div className={wizardStyles.content}>
      <h1>Change password</h1>
      <p>Confirm your current password, then choose a new one. Other admin sessions will be signed out.</p>
      <p className={wizardStyles.step}>Step {step} of 2</p>
      <form action={action} className={wizardStyles.form}>
        <div hidden={step !== 1} className={wizardStyles.fields}>
          <label htmlFor="current-password">Current password</label>
          <input id="current-password" name="currentPassword" type="password" autoComplete="current-password" maxLength={1024} className="field" required />
          <button type="button" className={styles.primary} onClick={() => {
            const input = document.getElementById("current-password") as HTMLInputElement;
            if (input.reportValidity()) setStep(2);
          }}>Continue</button>
        </div>
        <div hidden={step !== 2} className={wizardStyles.fields}>
          <label htmlFor="new-password">New password</label>
          <input id="new-password" name="newPassword" type="password" autoComplete="new-password" maxLength={1024} className="field" required={step === 2} />
          <p className={wizardStyles.hint}>At least 32 bytes. A long, unique passphrase works well.</p>
          <label htmlFor="confirm-password">Confirm new password</label>
          <input id="confirm-password" name="confirmPassword" type="password" autoComplete="new-password" maxLength={1024} className="field" required={step === 2} />
          <div className={wizardStyles.buttons}>
            <button type="button" className={styles.secondary} onClick={() => setStep(1)}>Back</button>
            <SubmitButton className={styles.primary} pendingLabel="Updating…">Update password</SubmitButton>
          </div>
        </div>
        {state && messages[state] && <p className={wizardStyles.error} role="alert">{messages[state]}{state === "incorrect" && <button type="button" onClick={() => setStep(1)}> Go back</button>}</p>}
      </form>
    </div>
  );
}
