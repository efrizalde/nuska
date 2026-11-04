import { afterEach, expect, it, vi } from "vitest";
import { adminEnabled, hasAdminSession, matchesAdminPassword, startAdminSession } from "../../src/lib/admin/session";

const store = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => store }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  store.get.mockReset();
  store.set.mockReset();
});

it("allows the default only in emulator-backed development", () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("ADMIN_PASSWORD", undefined);
  vi.stubEnv("FIRESTORE_EMULATOR_HOST", undefined);
  expect(matchesAdminPassword("2202")).toBe(false);
  vi.stubEnv("FIRESTORE_EMULATOR_HOST", "127.0.0.1:8080");
  expect(matchesAdminPassword("2202")).toBe(true);
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("ADMIN_PASSWORD", "2202");
  vi.stubEnv("RATE_LIMIT_SECRET", "test-rate-limit-secret");
  expect(adminEnabled()).toBe(false);
  expect(matchesAdminPassword("2202")).toBe(false);
});

it("rejects altered and expired admin cookies", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("ADMIN_PASSWORD", "a-configured-password-for-this-test");
  vi.stubEnv("RATE_LIMIT_SECRET", "test-rate-limit-secret");
  await startAdminSession();
  const [, token, options] = store.set.mock.calls[0];
  expect(options).toMatchObject({ secure: true, httpOnly: true, sameSite: "strict", path: "/admin" });
  store.get.mockReturnValue({ value: token });
  expect(await hasAdminSession()).toBe(true);
  store.get.mockReturnValue({ value: token.replace(/^[0-9]/, "9") });
  expect(await hasAdminSession()).toBe(false);
  store.get.mockReturnValue({ value: token });
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 3_600_000);
  expect(await hasAdminSession()).toBe(false);
});
