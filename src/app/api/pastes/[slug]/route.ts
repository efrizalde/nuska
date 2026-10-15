import { verifyEditKey } from "../../../../lib/security/edit-keys";
import { editKeyPepper, pasteService } from "../../../../lib/pastes/server";
import { limit, limitCheck } from "../../../../lib/pastes/rate-limit";
import { errorResponse, noStore, readJson } from "../../../../lib/pastes/http";
import { PasteError, type PasteRecord } from "../../../../lib/pastes/model";

async function recordKeyFailure(request: Request, error: unknown): Promise<void> {
  if (error instanceof PasteError && error.code === "forbidden") {
    await limit(request, "edit-key:failure").catch(() => {});
  }
}

export const runtime = "nodejs";
type Context = { params: Promise<{ slug: string }> };

function authorize(request: Request, pepper: string): (record: PasteRecord) => void {
  const key = request.headers.get("X-Paste-Edit-Key");
  if (!key) throw new PasteError("forbidden");
  return (record) => {
    if (!verifyEditKey(key, record.editKeyHash, pepper)) throw new PasteError("forbidden");
  };
}

export async function GET(request: Request, { params }: Context): Promise<Response> {
  try {
    const paste = await pasteService().get((await params).slug);
    return Response.json(request.headers.get("X-Paste-Meta") === "1" ? { ...paste, content: undefined } : paste, { headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: Context): Promise<Response> {
  try {
    await limit(request, "paste:update");
    await limitCheck(request, "edit-key:failure");
    const guard = authorize(request, editKeyPepper());
    const paste = await pasteService().update((await params).slug, await readJson(request), guard);
    return Response.json(paste, { headers: noStore });
  } catch (error) {
    await recordKeyFailure(request, error);
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: Context): Promise<Response> {
  try {
    await limit(request, "paste:delete");
    await limitCheck(request, "edit-key:failure");
    const guard = authorize(request, editKeyPepper());
    await pasteService().delete((await params).slug, guard);
    return new Response(null, { status: 204, headers: noStore });
  } catch (error) {
    await recordKeyFailure(request, error);
    return errorResponse(error);
  }
}
