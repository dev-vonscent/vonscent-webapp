import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `/api/cron/coupon-expiry-sms` (0215, туг `sms_coupon_expiry`):
 * - туг хаалттай / WeSend тохируулаагүй бол RPC ч дуудахгүй;
 * - авсан хэрэглэгч бүрт нэг SMS, өдрийн idempotency түлхүүртэй;
 * - алдаатайг суллана; кредит дууссан бол үлдсэнийг илгээхгүй, суллана.
 */

let flagOn = true;
let configured = true;
let due: unknown[] = [];
const rpc = vi.fn();
const sendSms = vi.fn();

class FakeWeSendError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

vi.mock("server-only", () => ({}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/cron-auth", () => ({ cronGuard: () => null }));
const logSms = vi.fn();
vi.mock("@/lib/sms-log", () => ({
  logSms: (...args: unknown[]) => logSms(...args),
}));
vi.mock("@/lib/feature-flags", () => ({ isFeatureEnabled: async () => flagOn }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/time", () => ({ ubToday: () => "2026-12-11" }));
vi.mock("@/lib/supabase/rpc", () => ({
  callRpc: async (_c: unknown, fn: string, args: unknown) => {
    rpc(fn, args);
    return fn === "claim_coupon_expiry_sms"
      ? { data: due, error: null }
      : { data: null, error: null };
  },
}));
vi.mock("@/lib/wesend", () => ({
  isWeSendConfigured: () => configured,
  maskPhone: (p: string) => p,
  sendSms: (...args: unknown[]) => sendSms(...args),
  WeSendError: FakeWeSendError,
}));

const { GET } = await import("./route");

function row(user: string, ids: string[]) {
  return {
    user_id: user,
    phone: "99112233",
    coupon_ids: ids,
    n: ids.length,
    type: "percent",
    value: 10,
    ends_at: "2026-12-14T00:00:00Z",
  };
}

async function run() {
  const res = await GET(new Request("http://x/api/cron/coupon-expiry-sms"));
  return res.json();
}

describe("coupon expiry SMS cron", () => {
  beforeEach(() => {
    flagOn = true;
    configured = true;
    due = [];
    rpc.mockClear();
    sendSms.mockReset();
    logSms.mockClear();
  });

  it("does nothing with the flag off or WeSend unconfigured", async () => {
    flagOn = false;
    expect((await run()).skipped).toBe("FEATURE_DISABLED");
    flagOn = true;
    configured = false;
    expect((await run()).skipped).toBe("WESEND_NOT_CONFIGURED");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sends one SMS per user with a per-day idempotency key", async () => {
    due = [row("u1", ["c1", "c2"]), row("u2", ["c3"])];
    sendSms.mockResolvedValue({ id: "m" });
    expect(await run()).toMatchObject({ due: 2, sent: 2, failed: 0 });
    expect(sendSms).toHaveBeenCalledTimes(2);
    const [params, key] = sendSms.mock.calls[0] ?? [];
    expect(params).toMatchObject({ to: "99112233" });
    expect(key).toBe("coupon-expiry:u1:2026-12-11");
    expect(rpc).not.toHaveBeenCalledWith("release_coupon_expiry_sms", expect.anything());
    expect(logSms).toHaveBeenCalledTimes(2);
    expect(logSms).toHaveBeenCalledWith(expect.anything(), "coupon_expiry", { id: "m" });
  });

  it("releases a failed user's coupons and keeps going", async () => {
    due = [row("u1", ["c1"]), row("u2", ["c2"])];
    sendSms
      .mockRejectedValueOnce(new FakeWeSendError("provider_failed"))
      .mockResolvedValueOnce({ id: "m" });
    expect(await run()).toMatchObject({ sent: 1, failed: 1, stopped: null });
    expect(rpc).toHaveBeenCalledWith("release_coupon_expiry_sms", { p_ids: ["c1"] });
  });

  it("stops on a fatal error and releases everything left", async () => {
    due = [row("u1", ["c1"]), row("u2", ["c2"]), row("u3", ["c3"])];
    sendSms.mockRejectedValueOnce(new FakeWeSendError("insufficient_credits"));
    expect(await run()).toMatchObject({
      sent: 0,
      failed: 1,
      stopped: "insufficient_credits",
    });
    expect(sendSms).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("release_coupon_expiry_sms", {
      p_ids: ["c1", "c2", "c3"],
    });
  });
});
