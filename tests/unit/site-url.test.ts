import { afterEach, describe, expect, it, vi } from "vitest";
import sitemap from "../../src/app/sitemap";
import { appOrigin } from "../../src/lib/pastes/server";

vi.mock("server-only", () => ({}));
afterEach(() => vi.unstubAllEnvs());

describe("site URL", () => {
  it("prefers APP_URL over the Vercel domain", () => {
    vi.stubEnv("APP_URL", "https://notes.example/path");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "my-nuska.vercel.app");
    expect(appOrigin()).toBe("https://notes.example");
  });

  it("uses the Vercel production domain over HTTPS when APP_URL is empty", () => {
    vi.stubEnv("APP_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "my-nuska.vercel.app");
    vi.stubEnv("NODE_ENV", "production");
    expect(appOrigin()).toBe("https://my-nuska.vercel.app");
    expect(sitemap()[0]?.url).toContain("https://my-nuska.vercel.app");
  });

  it("still fails closed when neither is set", () => {
    vi.stubEnv("APP_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    expect(() => appOrigin()).toThrow("unavailable");
  });
});
