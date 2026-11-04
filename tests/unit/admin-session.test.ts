import { afterEach, expect, it, vi } from "vitest";
import { adminEnabled, changeAdminPassword, hasAdminSession, matchesAdminPassword, startAdminSession } from "../../src/lib/admin/session";

const store = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
const credentials = vi.hoisted(() => ({ get: vi.fn(), replace: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => store }));
vi.mock("../../src/lib/admin/credential-repository", () => ({
  AdminCredentialRepository: class { get = credentials.get; replace = credentials.replace; },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  store.get.mockReset();
  store.set.mockReset();
  credentials.get.mockReset();
  credentials.replace.mockReset();
});

it("allows the default only in emulator-backed development", async () => {
  credentials.get.mockResolvedValue(null);
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("ADMIN_PASSWORD", undefined);
  vi.stubEnv("FIRESTORE_EMULATOR_HOST", undefined);
  expect(await matchesAdminPassword("2202")).toBe(false);
  vi.stubEnv("FIRESTORE_EMULATOR_HOST", "127.0.0.1:8080");
  expect(await matchesAdminPassword("2202")).toBe(true);
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("ADMIN_PASSWORD", "2202");
  vi.stubEnv("RATE_LIMIT_SECRET", "test-rate-limit-secret");
  expect(adminEnabled()).toBe(false);
  expect(await matchesAdminPassword("2202")).toBe(false);
});

it("rejects altered and expired admin cookies", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("ADMIN_PASSWORD", "a-configured-password-for-this-test");
  vi.stubEnv("RATE_LIMIT_SECRET", "test-rate-limit-secret");
  credentials.get.mockResolvedValue(null);
  await startAdminSession("a-configured-password-for-this-test");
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

it("changes a password, revokes old sessions, and allows recovery by rotating the deployment secret", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("ADMIN_PASSWORD", "original-production-recovery-secret-123");
  vi.stubEnv("RATE_LIMIT_SECRET", "test-rate-limit-secret");
  let stored: unknown = null;
  credentials.get.mockImplementation(async () => stored);
  credentials.replace.mockImplementation(async (_old, next) => { stored = next; return true; });
  await startAdminSession("original-production-recovery-secret-123");
  const oldToken = store.set.mock.calls[0][1];
  store.get.mockReturnValue({ value: oldToken });
  expect(await changeAdminPassword("wrong", "new-password-with-at-least-32-bytes")).toBe("incorrect");
  expect(credentials.replace).not.toHaveBeenCalled();
  expect(await changeAdminPassword("original-production-recovery-secret-123", "new-password-with-at-least-32-bytes")).toBe("ok");
  expect(await hasAdminSession()).toBe(false);
  expect(await matchesAdminPassword("original-production-recovery-secret-123")).toBe(false);
  expect(await matchesAdminPassword("new-password-with-at-least-32-bytes")).toBe(true);
  vi.stubEnv("ADMIN_PASSWORD", "new-production-recovery-secret-456789");
  expect(await matchesAdminPassword("new-password-with-at-least-32-bytes")).toBe(false);
  expect(await matchesAdminPassword("new-production-recovery-secret-456789")).toBe(true);
});
