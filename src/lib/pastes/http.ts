import { PasteError } from "./model";

const MAX_BODY_BYTES = 512 * 1024 + 16 * 1024;

export async function readJson(request: Request): Promise<unknown> {
  if (Number(request.headers.get("Content-Length")) > MAX_BODY_BYTES) throw new PasteError("too_large");
  if (!request.body) throw new PasteError("invalid");
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new PasteError("too_large");
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof PasteError) throw error;
    throw new PasteError("invalid");
  } finally {
    reader.releaseLock();
  }
}

export const noStore = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export function errorResponse(error: unknown): Response {
  if (!(error instanceof PasteError)) return Response.json({ error: "internal_error" }, { status: 500, headers: noStore });
  const status = { invalid: 400, too_large: 413, conflict: 409, not_found: 404, expired: 410, forbidden: 403, unavailable: 503, rate_limited: 429 }[error.code];
  return Response.json({ error: error.code, ...(error.field && { field: error.field }) }, { status, headers: noStore });
}
