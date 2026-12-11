import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `POST /api/auth/otp/send` (туг `sms_otp`, 0205):
 * - туг хаалттай → 404, юу ч илгээхгүй/бичихгүй;
 * - SMS-ийн мөнгө төлөхөөс өмнө утгагүй урсгалыг таслах (бүртгэлтэй/үгүй);
 * - нууц код солих → зөвхөн нэвтэрсэн хүний ӨӨРИЙН дугаар руу;
 * - WeSend-ийн асуудал / өдрийн хязгаар → 503 + verify.mn fallback.
 */

let flagOn = true;
let user: { id: string; email: string } | null = null;
let registered = false;
let globalOk = true;
const startOtp = vi.fn();

vi.mock("@/lib/feature-flags", () => ({
  isFeatureEnabled: async () => flagOn,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }) },
  }),
}));
vi.mock("@/lib/auth/phone", () => ({
  findUserIdByPhone: async () => (registered ? "u1" : null),
  isPhoneEmail: (e?: string | null) => Boolean(e?.endsWith("@phone.vonscent.mn")),
}));
vi.mock("@/lib/rate-limit", () => ({
  enforceRateLimit: async () => null,
  checkRateLimit: async () => ({ ok: globalOk }),
  retryMessage: () => "later",
}));
vi.mock("@/lib/sms-otp", () => ({
  startOtp: (...a: unknown[]) => startOtp(...a),
}));

const { POST } = await import("./route");

const call = (body: unknown) =>
  POST(
    new Request("http://x/api/auth/otp/send", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  flagOn = true;
  user = null;
  registered = false;
  globalOk = true;
  startOtp.mockReset();
  startOtp.mockResolvedValue({
    ok: true,
    sessionId: "ver_1",
    expiresAt: "2026-12-01T00:05:00Z",
  });
});

describe("POST /api/auth/otp/send", () => {
  it("404s while the flag is off and sends nothing", async () => {
    flagOn = false;
    const res = await call({ phone: "99112233", intent: "register" });
    expect(res.status).toBe(404);
    expect(startOtp).not.toHaveBeenCalled();
  });

  it("sends and returns the session, never the code", async () => {
    const res = await call({ phone: "99112233", intent: "register" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      sessionId: "ver_1",
      expiresAt: "2026-12-01T00:05:00Z",
      resendAfterSec: 60,
    });
    expect(startOtp).toHaveBeenCalledWith("99112233", {
      intent: "register",
      userId: null,
    });
  });

  it("refuses doomed flows before paying for an SMS", async () => {
    registered = true;
    expect((await call({ phone: "99112233", intent: "register" })).status).toBe(409);
    registered = false;
    expect((await call({ phone: "99112233", intent: "reset" })).status).toBe(404);
    expect(startOtp).not.toHaveBeenCalled();
  });

  it("change_passcode: needs a phone account and ignores the client's phone", async () => {
    expect(
      (await call({ phone: "88001122", intent: "change_passcode" })).status,
    ).toBe(401);
    user = { id: "u1", email: "99112233@phone.vonscent.mn" };
    const res = await call({ phone: "88001122", intent: "change_passcode" });
    expect(res.status).toBe(200);
    expect(startOtp).toHaveBeenCalledWith("99112233", {
      intent: "change_passcode",
      userId: "u1",
    });
  });

  it("falls back to verify.mn when WeSend is unavailable", async () => {
    startOtp.mockResolvedValue({ ok: false, error: "OTP_UNAVAILABLE" });
    const res = await call({ phone: "99112233", intent: "register" });
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      error: "OTP_UNAVAILABLE",
      fallback: "verify_mn",
    });
  });

  it("falls back once the daily global cap is spent", async () => {
    globalOk = false;
    const res = await call({ phone: "99112233", intent: "register" });
    expect(res.status).toBe(503);
    expect(startOtp).not.toHaveBeenCalled();
  });

  it("surfaces the resend cooldown as 429 + Retry-After", async () => {
    startOtp.mockResolvedValue({ ok: false, error: "COOLDOWN", retryAfter: 42 });
    const res = await call({ phone: "99112233", intent: "register" });
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("42");
    expect((await res.json()).error).toBe("COOLDOWN");
  });

  it("rejects malformed phones", async () => {
    expect((await call({ phone: "9911", intent: "register" })).status).toBe(400);
    expect((await call({ intent: "register" })).status).toBe(400);
  });
});
