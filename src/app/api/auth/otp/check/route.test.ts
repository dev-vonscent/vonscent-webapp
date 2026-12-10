import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `POST /api/auth/otp/check` (туг `sms_otp`, 0205, plan §5.2):
 * - туг хаалттай → 404, WeSend руу залгахгүй;
 * - буруу хэлбэр → 400, rate limit-ээс өмнө;
 * - checkOtp-ийн алдааг HTTP статус руу хөрвүүлэх.
 */

let flagOn = true;
let limited: Response | null = null;
const checkOtp = vi.fn();

vi.mock("@/lib/feature-flags", () => ({
  isFeatureEnabled: async () => flagOn,
}));
vi.mock("@/lib/rate-limit", () => ({
  enforceRateLimit: async () => limited,
}));
vi.mock("@/lib/sms-otp", () => ({
  checkOtp: (...a: unknown[]) => checkOtp(...a),
}));

const { POST } = await import("./route");

const call = (body: unknown) =>
  POST(
    new Request("http://x/api/auth/otp/check", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

const VALID = { sessionId: "ver_1", code: "123456" };

beforeEach(() => {
  flagOn = true;
  limited = null;
  checkOtp.mockReset();
  checkOtp.mockResolvedValue({ ok: true });
});

describe("POST /api/auth/otp/check", () => {
  it("is 404 when the flag is off", async () => {
    flagOn = false;
    const res = await call(VALID);
    expect(res.status).toBe(404);
    expect(checkOtp).not.toHaveBeenCalled();
  });

  it("rejects malformed codes", async () => {
    for (const code of ["12345", "1234567", "12a456", ""]) {
      const res = await call({ sessionId: "ver_1", code });
      expect(res.status).toBe(400);
    }
    expect((await call({ code: "123456" })).status).toBe(400);
    expect(checkOtp).not.toHaveBeenCalled();
  });

  it("honours the rate limit", async () => {
    limited = new Response(null, { status: 429 });
    expect((await call(VALID)).status).toBe(429);
    expect(checkOtp).not.toHaveBeenCalled();
  });

  it("returns ok on approval", async () => {
    const res = await call(VALID);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(checkOtp).toHaveBeenCalledWith("ver_1", "123456");
  });

  it("passes the remaining attempts on a wrong code", async () => {
    checkOtp.mockResolvedValue({
      ok: false,
      error: "WRONG_CODE",
      attemptsRemaining: 3,
    });
    const res = await call(VALID);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: "WRONG_CODE",
      attemptsRemaining: 3,
    });
  });

  it.each([
    ["NOT_FOUND", 400],
    ["EXPIRED", 410],
    ["TOO_MANY_ATTEMPTS", 429],
    ["CHECK_FAILED", 502],
  ])("maps %s to %i", async (error, status) => {
    checkOtp.mockResolvedValue({ ok: false, error });
    const res = await call(VALID);
    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error });
  });
});
