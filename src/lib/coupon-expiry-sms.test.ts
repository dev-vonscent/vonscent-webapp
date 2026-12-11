import { describe, expect, it } from "vitest";
import {
  SMS_LATIN_MAX,
  SMS_LATIN_RE,
  couponExpirySmsText,
} from "./coupon-expiry-sms";

describe("couponExpirySmsText", () => {
  it("writes a single percent coupon with the UB date", () => {
    // 16:30 UTC = маргааш 00:30 УБ.
    expect(
      couponExpirySmsText({
        n: 1,
        type: "percent",
        value: 10,
        endsAt: "2026-12-13T16:30:00Z",
      }),
    ).toBe(
      "Vonscent: Tanii 10% hyamdraltai coupon 12/14-nd duusna. Amjij ashiglaarai! https://vonscent.mn/account/coupons",
    );
  });

  it("groups digits with ASCII commas for a fixed amount", () => {
    expect(
      couponExpirySmsText({
        n: 1,
        type: "fixed",
        value: 15000,
        endsAt: "2026-12-14T00:00:00Z",
      }),
    ).toContain("Tanii 15,000 tugrugiin hyamdraltai coupon");
  });

  it("summarises several coupons", () => {
    expect(
      couponExpirySmsText({
        n: 3,
        type: "percent",
        value: 5,
        endsAt: "2026-12-14T00:00:00Z",
      }),
    ).toContain("Tanii 3 coupon udahgui duusna, ehniih n 12/14-nd.");
  });

  it("stays one Latin part even in the longest variants", () => {
    const longest = [
      { n: 1, type: "fixed" as const, value: 9_999_999 },
      { n: 1, type: "percent" as const, value: 100 },
      { n: 99, type: "percent" as const, value: 1 },
    ].map((d) => couponExpirySmsText({ ...d, endsAt: "2026-12-31T00:00:00Z" }));
    for (const text of longest) {
      expect(text).toMatch(SMS_LATIN_RE);
      expect(text.length).toBeLessThanOrEqual(SMS_LATIN_MAX);
    }
  });
});
