import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * SMS OTP-ийн сервер давхарга (0205, туг `sms_otp`): WeSend-ийн хариуг
 * `verify_mn_sessions`-ийн мөр болон манай алдааны код руу зөв хөрвүүлэх.
 */

type Row = Record<string, unknown>;
let rows: Row[] = [];
let insertError: { message: string } | null = null;

/** verify_mn_sessions-ийн хамгийн бага in-memory хувилбар. */
function table() {
  const filters: ((r: Row) => boolean)[] = [];
  let patch: Row | null = null;
  const q = {
    select: () => q,
    order: () => q,
    limit: () => q,
    eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
    gte: (k: string, v: string) => (
      filters.push((r) => String(r[k]) >= v),
      q
    ),
    update: (p: Row) => ((patch = p), q),
    insert: async (r: Row) => {
      if (insertError) return { error: insertError };
      rows.push({ status: "PENDING", consumed: false, created_at: new Date().toISOString(), ...r });
      return { error: null };
    },
    maybeSingle: async () => ({
      data: rows.find((r) => filters.every((f) => f(r))) ?? null,
    }),
    then: (resolve: (v: unknown) => void) => {
      if (patch) {
        for (const r of rows) if (filters.every((f) => f(r))) Object.assign(r, patch);
      }
      resolve({ error: null });
    },
  };
  return q;
}

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: () => table() }),
}));
vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn(),
  captureMessage: vi.fn(),
}));

const createVerify = vi.fn();
const checkVerify = vi.fn();
const getVerify = vi.fn();
let configured = true;

vi.mock("@/lib/wesend", async (orig) => {
  const real = await orig<typeof import("@/lib/wesend")>();
  return {
    ...real,
    isWeSendConfigured: () => configured,
    createVerify: (...a: unknown[]) => createVerify(...a),
    checkVerify: (...a: unknown[]) => checkVerify(...a),
    getVerify: (...a: unknown[]) => getVerify(...a),
  };
});

const { WeSendError } = await import("@/lib/wesend");
const { startOtp, checkOtp } = await import("./sms-otp");

const PHONE = "99112233";
const pending = (id = "ver_1") => ({
  id,
  status: "pending",
  channel: "sms",
  to: PHONE,
  sandbox: true,
  expires_at: new Date(Date.now() + 300_000).toISOString(),
});

beforeEach(() => {
  rows = [];
  insertError = null;
  configured = true;
  createVerify.mockReset();
  checkVerify.mockReset();
  getVerify.mockReset();
});

describe("startOtp", () => {
  it("sends a 6-digit Latin-branded code and stores a wesend row", async () => {
    createVerify.mockResolvedValue(pending());
    const r = await startOtp(PHONE, { intent: "register", userId: null });
    expect(r).toMatchObject({ ok: true, sessionId: "ver_1" });
    expect(createVerify).toHaveBeenCalledWith(
      expect.objectContaining({
        to: PHONE,
        brand: "Vonscent",
        code_length: 6,
        ttl: 300,
      }),
    );
    expect(rows[0]).toMatchObject({
      session_id: "ver_1",
      provider: "wesend",
      intent: "register",
      phone: PHONE,
    });
  });

  it("enforces the resend cooldown without calling WeSend", async () => {
    createVerify.mockResolvedValue(pending());
    await startOtp(PHONE, { intent: "register" });
    const r = await startOtp(PHONE, { intent: "register" });
    expect(r).toMatchObject({ ok: false, error: "COOLDOWN" });
    expect(createVerify).toHaveBeenCalledTimes(1);
  });

  it("falls back to verify.mn on provider-side failures", async () => {
    for (const code of [
      "provider_failed",
      "insufficient_credits",
      "subscription_required",
      "unsupported_number",
      "network_error",
    ]) {
      rows = [];
      createVerify.mockRejectedValueOnce(new WeSendError(502, code, code));
      expect(await startOtp(PHONE, { intent: "reset" })).toEqual({
        ok: false,
        error: "OTP_UNAVAILABLE",
      });
    }
  });

  it("does NOT offer the fallback for the user's own limits", async () => {
    createVerify.mockRejectedValueOnce(
      new WeSendError(429, "recipient_rate_limited", "x", {}, null, 120),
    );
    expect(await startOtp(PHONE, { intent: "reset" })).toEqual({
      ok: false,
      error: "RECIPIENT_LIMITED",
      retryAfter: 120,
    });
    createVerify.mockRejectedValueOnce(
      new WeSendError(429, "max_attempts_reached", "x"),
    );
    expect(await startOtp(PHONE, { intent: "reset" })).toMatchObject({
      error: "TOO_MANY_ATTEMPTS",
    });
  });

  it("is unavailable when WeSend is not configured (e.g. sandbox key in prod)", async () => {
    configured = false;
    expect(await startOtp(PHONE, { intent: "register" })).toMatchObject({
      error: "OTP_UNAVAILABLE",
    });
    expect(createVerify).not.toHaveBeenCalled();
  });

  it("falls back when the session row can't be stored", async () => {
    createVerify.mockResolvedValue(pending());
    insertError = { message: "boom" };
    expect(await startOtp(PHONE, { intent: "register" })).toMatchObject({
      error: "OTP_UNAVAILABLE",
    });
  });
});

describe("checkOtp", () => {
  beforeEach(async () => {
    createVerify.mockResolvedValue(pending());
    await startOtp(PHONE, { intent: "register" });
  });

  it("marks the session VERIFIED on approval", async () => {
    checkVerify.mockResolvedValue({ ...pending(), status: "approved" });
    expect(await checkOtp("ver_1", "000000")).toEqual({ ok: true });
    expect(rows[0].status).toBe("VERIFIED");
    expect(rows[0].verified_at).toBeTruthy();
  });

  it("reports wrong codes with the remaining attempts", async () => {
    checkVerify.mockRejectedValue(
      new WeSendError(422, "invalid_code", "x", { attempts_remaining: 4 }),
    );
    expect(await checkOtp("ver_1", "123456")).toEqual({
      ok: false,
      error: "WRONG_CODE",
      attemptsRemaining: 4,
    });
    expect(rows[0].status).toBe("PENDING");
  });

  it("expires the session on expiry / too many attempts", async () => {
    checkVerify.mockRejectedValue(
      new WeSendError(410, "verification_expired", "x"),
    );
    expect(await checkOtp("ver_1", "123456")).toMatchObject({
      error: "EXPIRED",
    });
    expect(rows[0].status).toBe("EXPIRED");
    // Дараагийн оролдлого WeSend руу явахгүй.
    checkVerify.mockClear();
    expect(await checkOtp("ver_1", "000000")).toMatchObject({
      error: "EXPIRED",
    });
    expect(checkVerify).not.toHaveBeenCalled();
  });

  it("recovers an approval whose response was lost", async () => {
    checkVerify.mockRejectedValue(
      new WeSendError(400, "invalid_request", "already approved"),
    );
    getVerify.mockResolvedValue({ ...pending(), status: "approved" });
    expect(await checkOtp("ver_1", "000000")).toEqual({ ok: true });
    expect(rows[0].status).toBe("VERIFIED");
  });

  it("refuses unknown and already-consumed sessions", async () => {
    expect(await checkOtp("nope", "000000")).toMatchObject({
      error: "NOT_FOUND",
    });
    rows[0].consumed = true;
    expect(await checkOtp("ver_1", "000000")).toMatchObject({
      error: "NOT_FOUND",
    });
    expect(checkVerify).not.toHaveBeenCalled();
  });
});
