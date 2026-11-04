"use server";

import { redirect } from "next/navigation";
import { deleteAdminPaste } from "../../lib/admin/pastes";
import { adminEnabled, endAdminSession, matchesAdminPassword, startAdminSession } from "../../lib/admin/session";
import { PasteError } from "../../lib/pastes/model";
import { limitAdminLogin } from "../../lib/pastes/rate-limit";
import { adminUrl, parseAdminSlug } from "./location";

export async function signIn(form: FormData) {
  if (!adminEnabled()) redirect("/admin");
  try {
    await limitAdminLogin();
  } catch (error) {
    redirect(error instanceof PasteError && error.code === "rate_limited" ? "/admin?status=limited" : "/admin?status=unavailable");
  }
  if (!matchesAdminPassword(form.get("password"))) redirect("/admin?status=incorrect");
  await startAdminSession();
  redirect("/admin");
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
