import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `POST /api/auth/phone/login`: хориглосон данс (0213 → Auth `user_banned`)
 * нь 403 BLOCKED буцааж, буруу оролдлогод тоологдохгүй.
 */

let signInError: { code?: string; message: string } | null = null;
const recordFailedLogin = vi.fn(async () => 4);
const clearLoginAttempts = vi.fn(async () => {});
let ipBlocked = false;
const consumeIp = vi.fn(async () => ({ ok: true }));

vi.mock("@/lib/rate-limit", () => ({
  peekRateLimit: async () => ({
    ok: !ipBlocked,
    retryAfter: ipBlocked ? 120 : 0,
  }),
  checkRateLimit: () => consumeIp(),
  tooManyRequests: () =>
    new Response(JSON.stringify({ error: "RATE_LIMITED" }), { status: 429 }),
}));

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
  ipBlocked = false;
  consumeIp.mockClear();
  recordFailedLogin.mockClear();
  clearLoginAttempts.mockClear();
});

describe("POST /api/auth/phone/login", () => {
  it("signs in", async () => {
    expect((await call()).status).toBe(200);
    expect(clearLoginAttempts).toHaveBeenCalled();
    // Амжилттай нэвтрэлт IP-ийн хувинг зарцуулахгүй (операторын NAT).
    expect(consumeIp).not.toHaveBeenCalled();
  });

  it("counts a wrong passcode", async () => {
    signInError = { code: "invalid_credentials", message: "Invalid" };
    const res = await call();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "WRONG_CREDENTIALS", left: 4 });
    expect(recordFailedLogin).toHaveBeenCalled();
    expect(consumeIp).toHaveBeenCalled();
  });

  it("refuses an IP with too many wrong passcodes before trying any", async () => {
    ipBlocked = true;
    const res = await call();
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "RATE_LIMITED" });
    expect(recordFailedLogin).not.toHaveBeenCalled();
  });

  it("reports a blocked account without counting an attempt", async () => {
    signInError = { code: "user_banned", message: "User is banned" };
    const res = await call();
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "BLOCKED" });
    expect(recordFailedLogin).not.toHaveBeenCalled();
    expect(consumeIp).not.toHaveBeenCalled();
  });
});
