import { describe, expect, it } from "vitest";
import {
  optionAvailability,
  optionLocked,
  optionMaterialCost,
  optionSuggestedPrice,
  type PackagingOptionMaterial,
} from "./options";

const box: PackagingOptionMaterial = {
  materialId: "a",
  name: "Хатуу дөрвөлжин хайрцаг",
  kind: "box",
  qty: 1,
  unitCost: 1250.5,
  price: 5000,
  isActive: true,
  available: 3,
};
const bag: PackagingOptionMaterial = {
  ...box,
  materialId: "b",
  name: "Christmas уут",
  kind: "seasonal",
  unitCost: 400,
  price: 2000,
  qty: 2,
};

describe("option cost and price", () => {
  it("sums materials × qty", () => {
    expect(optionMaterialCost([box, bag])).toBe(1251 + 800);
    expect(optionSuggestedPrice([box, bag])).toBe(5000 + 4000);
  });
});

describe("optionLocked", () => {
  it("locks used seasonal options only", () => {
    expect(optionLocked({ isSeasonal: true, orderCount: 1 })).toBe(true);
    expect(optionLocked({ isSeasonal: true, orderCount: 0 })).toBe(false);
    expect(optionLocked({ isSeasonal: false, orderCount: 5 })).toBe(false);
  });
});

describe("optionAvailability", () => {
  const base = {
    isActive: true,
    visibleFrom: "2026-12-01",
    visibleTo: "2026-12-31",
    materials: [box, bag],
  };
  it("is available inside the window with stock", () => {
    expect(optionAvailability(base, "2026-12-01")).toEqual({ ok: true });
    expect(optionAvailability(base, "2026-12-31")).toEqual({ ok: true });
  });
  it("respects the window and status", () => {
    expect(optionAvailability(base, "2026-11-30")).toMatchObject({
      reason: "not_yet",
    });
    expect(optionAvailability(base, "2027-01-01")).toMatchObject({
      reason: "ended",
    });
    expect(
      optionAvailability({ ...base, isActive: false }, "2026-12-10"),
    ).toMatchObject({ reason: "inactive" });
  });
  it("needs every material active and in stock", () => {
    expect(
      optionAvailability(
        { ...base, materials: [box, { ...bag, isActive: false }] },
        "2026-12-10",
      ),
    ).toMatchObject({ reason: "material_off" });
    expect(
      optionAvailability(
        { ...base, materials: [box, { ...bag, available: 1 }] },
        "2026-12-10",
      ),
    ).toMatchObject({ reason: "sold_out" });
  });
});
