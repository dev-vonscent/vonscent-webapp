import { describe, expect, it } from "vitest";
import { ubMonthStart, upcomingHoliday } from "./wesend-usage-lib";

const NEW_YEAR = {
  name: "Шинэ жил",
  starts_on: "2026-12-31",
  ends_on: "2027-01-01",
  rate_multiplier: 2,
};
const TSAGAAN_SAR = {
  name: "Цагаан сар",
  starts_on: "2027-02-06",
  ends_on: "2027-02-09",
  rate_multiplier: 2,
};

describe("wesend usage helpers", () => {
  it("starts the month at UB midnight", () => {
    expect(ubMonthStart("2026-12-11")).toBe("2026-12-01T00:00:00+08:00");
  });

  it("shows the nearest surcharge within 30 days, including an ongoing one", () => {
    const list = [TSAGAAN_SAR, NEW_YEAR];
    expect(upcomingHoliday(list, "2026-12-11")?.name).toBe("Шинэ жил");
    expect(upcomingHoliday(list, "2027-01-01")?.name).toBe("Шинэ жил");
    expect(upcomingHoliday(list, "2027-01-02")).toBeNull();
    expect(upcomingHoliday(list, "2027-01-10")?.name).toBe("Цагаан сар");
  });

  it("ignores ×1 entries", () => {
    expect(
      upcomingHoliday([{ ...NEW_YEAR, rate_multiplier: 1 }], "2026-12-11"),
    ).toBeNull();
  });
});
