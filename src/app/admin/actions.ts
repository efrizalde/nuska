"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { deleteAdminPaste } from "../../lib/admin/pastes";
import { adminEnabled, changeAdminPassword, endAdminSession, matchesAdminPassword, startAdminSession } from "../../lib/admin/session";
import { PasteError } from "../../lib/pastes/model";
import { limitAdminLogin } from "../../lib/pastes/rate-limit";
import { adminUrl, parseAdminSlug } from "./location";

export async function signIn(form: FormData) {
  if (!adminEnabled()) redirect("/admin");
  try {
    await limitAdminLogin(await headers());
  } catch (error) {
    redirect(error instanceof PasteError && error.code === "rate_limited" ? "/admin?status=limited" : "/admin?status=unavailable");
  }
  let correct: boolean;
  try { correct = await matchesAdminPassword(form.get("password")); }
  catch { redirect("/admin?status=unavailable"); }
  if (!correct) redirect("/admin?status=incorrect");
  let started: boolean;
  try { started = await startAdminSession(form.get("password")); }
  catch { redirect("/admin?status=unavailable"); }
  if (!started) redirect("/admin?status=incorrect");
  redirect("/admin");
}

export async function updatePassword(_previous: string, form: FormData): Promise<string> {
  let result: string;
  try {
    await limitAdminLogin(await headers());
    if (form.get("newPassword") !== form.get("confirmPassword")) return "mismatch";
    result = await changeAdminPassword(form.get("currentPassword"), form.get("newPassword"));
  } catch (error) {
    return error instanceof PasteError && error.code === "rate_limited" ? "limited" : "unavailable";
  }
  if (result === "ok") redirect("/admin/password?status=updated");
  return result;
}

export async function signOut() {
  await endAdminSession();
  redirect("/admin");
}

export async function removePaste(form: FormData) {
  const slug = form.get("slug");
  const createdAt = form.get("createdAt");
  const location = { after: parseAdminSlug(form.get("after")), slug: parseAdminSlug(form.get("lookup")) };
  if (typeof slug !== "string" || typeof createdAt !== "string") redirect(adminUrl({ ...location, status: "failed" }));
  try {
    await deleteAdminPaste(slug, createdAt);
  } catch (error) {
    if (error instanceof PasteError && error.code === "forbidden") redirect("/admin?status=expired");
    redirect(adminUrl({ ...location, status: "failed" }));
  }
  redirect(adminUrl({ ...location, status: "deleted" }));
}
