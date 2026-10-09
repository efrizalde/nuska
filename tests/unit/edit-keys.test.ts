import { describe, expect, it } from "vitest";
import { createEditKey, digestEditKey, verifyEditKey } from "../../src/lib/security/edit-keys";

const pepper = "test-only-pepper-long-enough-for-unit-tests";

describe("edit keys", () => {
  it("issues 256-bit bearer keys and verifies only matching fixed-length digests", () => {
    const key = createEditKey();
    const digest = digestEditKey(key, pepper);
    expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(verifyEditKey(key, digest, pepper)).toBe(true);
    expect(verifyEditKey(createEditKey(), digest, pepper)).toBe(false);
    expect(verifyEditKey(key, "bad", pepper)).toBe(false);
    expect(verifyEditKey("not-a-key", digest, pepper)).toBe(false);
    expect(digestEditKey(key, "another-test-pepper-with-32-plus-bytes")).not.toBe(digest);
  });
});
