import { describe, expect, it } from "vitest";
import { buildHint, reviewHint } from "./menu-perks";

describe("menu perks hints", () => {
  it("тохиргооны тоог тайлбарт оруулна", () => {
    const perks = { buildDiscountPct: 7, reviewPoints: 800 };
    expect(buildHint(perks)).toBe(
      "Хүссэн үнэртнээрээ багц үүсгэвэл 7% хямдралтай",
    );
    expect(reviewHint(perks)).toContain("+800 оноо");
  });

  it("0 эсвэл уншиж чадаагүй үед тоогүй тайлбар", () => {
    for (const perks of [null, { buildDiscountPct: 0, reviewPoints: 0 }]) {
      expect(buildHint(perks)).not.toMatch(/\d/);
      expect(reviewHint(perks)).not.toMatch(/\d/);
    }
  });
});
