import { describe, expect, it } from "vitest";
import { LEFTOVER_SORT_OPTIONS, parseExtraSort, sortExtras } from "./sort";

const item = (id: string, over: object = {}) => ({
  id,
  soldOut: false,
  fromPrice: 1000,
  sort: 0,
  categorySort: 0,
  createdAt: "2026-10-01",
  leftover: null as { remainingMl: number } | null,
  ...over,
});

describe("sortExtras", () => {
  it("дууссан нь сүүлд, үнээр", () => {
    const out = sortExtras(
      [
        item("a", { fromPrice: 500, soldOut: true }),
        item("b", { fromPrice: 3000 }),
        item("c", { fromPrice: 2000 }),
      ],
      "price_asc",
    );
    expect(out.map((i) => i.id)).toEqual(["c", "b", "a"]);
  });
  it("танихгүй утга → recommended", () => {
    expect(parseExtraSort("x")).toBe("recommended");
    // «Шинэ эхэндээ» хасагдсан — хуучин холбоос «Санал болгох».
    expect(parseExtraSort("new")).toBe("recommended");
  });
  it("үлдэгдлээр зөвхөн «Үлдэгдэлтэй шил» табад", () => {
    expect(parseExtraSort("remaining_desc")).toBe("recommended");
    expect(parseExtraSort("remaining_desc", LEFTOVER_SORT_OPTIONS)).toBe(
      "remaining_desc",
    );
    const out = sortExtras(
      [
        item("a", { leftover: { remainingMl: 20 } }),
        item("b", { leftover: { remainingMl: 60 } }),
        item("c", { leftover: { remainingMl: 90 }, soldOut: true }),
      ],
      "remaining_desc",
    );
    expect(out.map((i) => i.id)).toEqual(["b", "a", "c"]);
  });
});
