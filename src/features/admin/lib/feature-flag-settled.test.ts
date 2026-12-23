import { describe, expect, it } from "vitest";
import { FEATURE_FLAG_SETTLED_DAYS } from "@/lib/constants";
import { isFlagSettled } from "./feature-flag-settled";

const now = Date.parse("2026-12-23T00:00:00Z");
const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();

describe("isFlagSettled", () => {
  it("асаалттай: зөвхөн хугацаа хүрсэн үед", () => {
    const flag = (d: number) => ({
      enabled: true,
      updatedAt: daysAgo(d),
      retired: false,
    });
    expect(isFlagSettled(flag(FEATURE_FLAG_SETTLED_DAYS), now)).toBe(true);
    expect(isFlagSettled(flag(FEATURE_FLAG_SETTLED_DAYS - 1), now)).toBe(false);
  });

  it("хаалттай туг хэдэн ч хоносон үндсэн жагсаалтад үлдэнэ", () => {
    expect(
      isFlagSettled(
        { enabled: false, updatedAt: daysAgo(365), retired: false },
        now,
      ),
    ).toBe(false);
  });

  it("болиулсан туг: хаалттай бол хураагдана, дөнгөж асаавал харагдана", () => {
    const base = { updatedAt: daysAgo(1), retired: true };
    expect(isFlagSettled({ ...base, enabled: false }, now)).toBe(true);
    expect(isFlagSettled({ ...base, enabled: true }, now)).toBe(false);
  });
});
