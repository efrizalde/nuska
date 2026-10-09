import { expect, it } from "vitest";
import ShareImage from "../../src/app/opengraph-image";

it("renders the share card as a 1200 by 630 PNG", async () => {
  const response = ShareImage();
  expect(response.headers.get("Content-Type")).toBe("image/png");
  const bytes = await response.arrayBuffer();
  expect(Array.from(new Uint8Array(bytes, 0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  const header = new DataView(bytes);
  expect(header.getUint32(16)).toBe(1200);
  expect(header.getUint32(20)).toBe(630);
});
