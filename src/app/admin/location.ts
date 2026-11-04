import { validateSlug } from "../../lib/pastes/validation";

export function parseAdminSlug(value: unknown) {
  if (typeof value !== "string") return;
  try { return validateSlug(value.trim()); } catch { return; }
}

export function adminUrl({ after, slug, status }: { after?: string; slug?: string; status?: string } = {}) {
  const params = new URLSearchParams();
  if (slug) params.set("slug", slug);
  else if (after) params.set("after", after);
  if (status) params.set("status", status);
  return params.size ? `/admin?${params}` : "/admin";
}
