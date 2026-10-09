import { errorResponse, noStore } from "../../../lib/pastes/http";
import { pasteService } from "../../../lib/pastes/server";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  try {
    const paste = await pasteService().get((await params).slug);
    return new Response(paste.content, { headers: {
      ...noStore,
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": "inline",
      "X-Robots-Tag": "noindex, nofollow",
    } });
  } catch (error) {
    return errorResponse(error);
  }
}
