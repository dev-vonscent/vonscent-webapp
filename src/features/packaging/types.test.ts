import { describe, expect, it } from "vitest";
import { packagingMaterialStatus, toPackagingMaterial } from "./types";

const row = {
  id: "m1",
  name: "Хатуу дөрвөлжин хайрцаг",
  kind: "box" as const,
  on_hand: 12,
  reserved: 4,
  unit_cost: "1250.50",
  price: 5000,
  low_threshold: 5,
  is_active: true,
  note: "",
  sort: 0,
  updated_at: "2026-12-14T00:00:00Z",
};

describe("toPackagingMaterial", () => {
  it("maps numeric cost and available", () => {
    const m = toPackagingMaterial(row);
    expect(m.unitCost).toBe(1250.5);
    expect(m.available).toBe(8);
  });
});

describe("packagingMaterialStatus", () => {
  it("labels states in words", () => {
    expect(packagingMaterialStatus(toPackagingMaterial(row)).text).toBe("8");
    expect(
      packagingMaterialStatus(toPackagingMaterial({ ...row, reserved: 8 })),
    ).toEqual({ text: "Цөөхөн · 4", tone: "low" });
    expect(
      packagingMaterialStatus(toPackagingMaterial({ ...row, reserved: 12 }))
        .text,
    ).toBe("Дууссан");
    expect(
      packagingMaterialStatus(toPackagingMaterial({ ...row, is_active: false }))
        .text,
    ).toBe("Идэвхгүй");
  });
});
