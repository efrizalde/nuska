import { ImageResponse } from "next/og";
import { createElement } from "react";
import { PasteShareImage } from "../../../components/paste-share-image";
import { markdownExcerpt } from "../../../lib/markdown/excerpt";
import { shareImage } from "../../../lib/metadata";
import { errorResponse, noStore } from "../../../lib/pastes/http";
import { limit } from "../../../lib/pastes/rate-limit";
import { pasteService } from "../../../lib/pastes/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  try {
    await limit(request, "paste:share-image");
    const paste = await pasteService().get((await params).slug);
    return new ImageResponse(createElement(PasteShareImage, {
      title: paste.title ?? paste.slug,
      excerpt: markdownExcerpt(paste.content),
      slug: paste.slug,
    }), { width: shareImage.width, height: shareImage.height, headers: { ...noStore, "X-Robots-Tag": "noindex, nofollow" } });
  } catch (error) {
    return errorResponse(error);
  }
}
