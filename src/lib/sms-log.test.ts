import { beforeEach, describe, expect, it, vi } from "vitest";

let flagOn = true;
const inserts: unknown[] = [];
let insertError: { message: string } | null = null;

vi.mock("server-only", () => ({}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/feature-flags", () => ({ isFeatureEnabled: async () => flagOn }));

const { logSms } = await import("./sms-log");

const admin = {
  from: () => ({
    insert: async (row: unknown) => {
      inserts.push(row);
      return { error: insertError };
    },
  }),
} as never;

describe("logSms", () => {
  beforeEach(() => {
    flagOn = true;
    inserts.length = 0;
    insertError = null;
  });

  it("writes nothing with the flag off", async () => {
    flagOn = false;
    await logSms(admin, "otp", { id: "v1", credits: 80 });
    expect(inserts).toHaveLength(0);
  });

  it("stores the WeSend response's cost", async () => {
    await logSms(admin, "coupon_expiry", {
      id: "m1",
      credits: 160,
      parts: 1,
      rate_multiplier: 2,
      sandbox: false,
    });
    expect(inserts[0]).toEqual({
      kind: "coupon_expiry",
      wesend_id: "m1",
      credits: 160,
      parts: 1,
      rate_multiplier: 2,
      sandbox: false,
    });
  });

  it("never throws when the insert fails", async () => {
    insertError = { message: "boom" };
    await expect(logSms(admin, "otp", { credits: 80 })).resolves.toBeUndefined();
  });
});
