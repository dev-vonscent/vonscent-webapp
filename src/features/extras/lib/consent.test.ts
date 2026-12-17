import { describe, expect, it } from "vitest";
import { usedGoodsConsentText, usedGoodsItemLabel } from "./consent";

describe("usedGoodsConsentText", () => {
  it("нэг бараа «Энэ нь», олон бол «Эдгээр нь»", () => {
    expect(usedGoodsConsentText(1)).toMatch(/^Энэ нь хэрэглэсэн бараа тул/);
    expect(usedGoodsConsentText(2)).toMatch(/^Эдгээр нь хэрэглэсэн бараа тул/);
  });

  it("тодорхойгүй (хуучин сагс) үед ерөнхий эхлэл", () => {
    expect(usedGoodsConsentText(0)).toMatch(
      /^Сагсанд буй хоосон болон үлдэгдэлтэй шил нь хэрэглэсэн/,
    );
  });
});

describe("usedGoodsItemLabel", () => {
  it("үлдэгдэлтэй шил горимоор, бусад нь ангиллын нэрээр", () => {
    expect(
      usedGoodsItemLabel({
        name: "Absolu Aventus",
        mode: "leftover_liquid",
        categoryName: "Шилтэй ус",
      }),
    ).toBe("Absolu Aventus (үлдэгдэлтэй шил)");
    expect(
      usedGoodsItemLabel({
        name: "Le Male Elixir",
        mode: "local_quantity",
        categoryName: "Хоосон шил",
      }),
    ).toBe("Le Male Elixir (хоосон шил)");
  });
});
