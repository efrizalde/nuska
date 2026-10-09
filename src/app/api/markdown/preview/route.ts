import { renderMarkdownHtml } from "../../../../lib/markdown/preview";
import { errorResponse, noStore, readJson } from "../../../../lib/pastes/http";
import { PasteError } from "../../../../lib/pastes/model";
import { limit } from "../../../../lib/pastes/rate-limit";
import { validateCreate } from "../../../../lib/pastes/validation";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  try {
    await limit(request, "markdown:preview");
    const input = await readJson(request);
    if (!input || typeof input !== "object" || !("content" in input) || typeof input.content !== "string") {
      throw new PasteError("invalid", "content");
    }
    if (input.content) validateCreate({ content: input.content });
    return Response.json({ html: await renderMarkdownHtml(input.content) }, { headers: noStore });
  } catch (error) {
    return errorResponse(error);
  }
}
