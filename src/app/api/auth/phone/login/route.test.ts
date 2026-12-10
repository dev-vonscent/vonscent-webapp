import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `POST /api/auth/phone/login`: хориглосон данс (0213 → Auth `user_banned`)
 * нь 403 BLOCKED буцааж, буруу оролдлогод тоологдохгүй.
 */

let signInError: { code?: string; message: string } | null = null;
const recordFailedLogin = vi.fn(async () => 4);
const clearLoginAttempts = vi.fn(async () => {});

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { signInWithPassword: async () => ({ error: signInError }) },
  }),
}));
vi.mock("@/lib/auth/phone", () => ({
  PASSCODE_RE: /^\d{4}$/u,
  checkLoginAttempts: async () => ({ ok: true }),
  clearLoginAttempts: () => clearLoginAttempts(),
  recordFailedLogin: () => recordFailedLogin(),
  derivePassword: (p: string) => `pw-${p}`,
  phoneEmail: (p: string) => `${p}@phone.vonscent.mn`,
}));

const { POST } = await import("./route");

const call = () =>
  POST(
    new Request("http://x/api/auth/phone/login", {
      method: "POST",
      body: JSON.stringify({ phone: "99112233", passcode: "1234" }),
    }),
  );

beforeEach(() => {
  signInError = null;
  recordFailedLogin.mockClear();
  clearLoginAttempts.mockClear();
});

describe("POST /api/auth/phone/login", () => {
  it("signs in", async () => {
    expect((await call()).status).toBe(200);
    expect(clearLoginAttempts).toHaveBeenCalled();
  });

  it("counts a wrong passcode", async () => {
    signInError = { code: "invalid_credentials", message: "Invalid" };
    const res = await call();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "WRONG_CREDENTIALS", left: 4 });
    expect(recordFailedLogin).toHaveBeenCalled();
  });

  it("reports a blocked account without counting an attempt", async () => {
    signInError = { code: "user_banned", message: "User is banned" };
    const res = await call();
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "BLOCKED" });
    expect(recordFailedLogin).not.toHaveBeenCalled();
  });
});
