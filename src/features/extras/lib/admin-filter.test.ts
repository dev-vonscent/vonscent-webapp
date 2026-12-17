import { describe, expect, it } from "vitest";
import { extraTab, initialExtraTab, parseExtraTab } from "./admin-filter";

const row = (categorySlug: string, mode: string) => ({
  categorySlug,
  mode: mode as "local_quantity",
});

describe("админы таб", () => {
  it("үнэртний гурван шил тус бүр, бусад нь «Дагалдах хэрэгсэл»", () => {
    expect(extraTab(row("empty-bottle", "local_quantity"))).toBe("empty");
    expect(extraTab(row("bottled", "local_quantity"))).toBe("sealed");
    expect(extraTab(row("bottled", "leftover_liquid"))).toBe("leftover");
    expect(extraTab(row("syringe", "local_quantity"))).toBe("accessory");
    expect(extraTab(row("vial", "shared_vial"))).toBe("accessory");
    expect(extraTab(row("gift-box", "local_quantity"))).toBe("accessory");
  });

  it("танихгүй утгыг хүлээж авахгүй («Бүгд» байхгүй)", () => {
    expect(parseExtraTab("leftover")).toBe("leftover");
    expect(parseExtraTab("all")).toBeNull();
    expect(parseExtraTab(undefined)).toBeNull();
  });

  it("нээх таб: URL, эс бөгөөс «Бүтэн үнэртэн»", () => {
    expect(initialExtraTab("leftover")).toBe("leftover");
    expect(initialExtraTab("junk")).toBe("sealed");
    expect(initialExtraTab(undefined)).toBe("sealed");
  });
});
