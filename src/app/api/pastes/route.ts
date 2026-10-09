import { createEditKey, digestEditKey } from "../../../lib/security/edit-keys";
import { appOrigin, editKeyPepper, pasteService } from "../../../lib/pastes/server";
import { limit } from "../../../lib/pastes/rate-limit";
import { verifyTurnstile } from "../../../lib/security/turnstile";
import { errorResponse, noStore, readJson } from "../../../lib/pastes/http";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  try {
    await limit(request, "paste:create");
    const origin = appOrigin();
    const pepper = editKeyPepper();
    const input = await readJson(request);
    await verifyTurnstile(input && typeof input === "object" ? (input as { turnstileToken?: unknown }).turnstileToken : undefined, request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "");
    const editKey = createEditKey();
    const paste = await pasteService().create(input, digestEditKey(editKey, pepper));
    return Response.json({ ...paste, url: `${origin}/${paste.slug}`, editKey }, { status: 201, headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
