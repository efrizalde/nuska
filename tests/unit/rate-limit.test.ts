import { afterEach, expect, it, vi } from "vitest";
import { limitAdminLogin } from "../../src/lib/pastes/rate-limit";

vi.mock("server-only", () => ({}));
vi.mock("../../src/lib/firebase/admin", () => ({ adminFirestore: vi.fn() }));
afterEach(() => vi.unstubAllEnvs());

it("limits admin sign-in per client so one client can't lock out another", async () => {
  vi.stubEnv("RATE_LIMIT_SECRET", "test-rate-limit-secret");
  const from = (ip: string) => new Headers({ "x-forwarded-for": ip });
  await expect((async () => { for (let i = 0; i < 20; i++) await limitAdminLogin(from("203.0.113.5")); })()).rejects.toMatchObject({ code: "rate_limited" });
  await expect(limitAdminLogin(from("203.0.113.6"))).resolves.toBeUndefined();
});
