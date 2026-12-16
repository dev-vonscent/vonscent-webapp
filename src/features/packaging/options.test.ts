import { describe, expect, it } from "vitest";
import {
  optionAvailability,
  packagingStockStatus,
  toPackagingOption,
} from "./options";

const base = {
  isActive: true,
  visibleFrom: null,
  visibleTo: null,
  available: 3,
};

describe("optionAvailability", () => {
  const today = "2026-12-16";
  it("ok when active, in range and in stock", () => {
    expect(optionAvailability(base, today)).toEqual({ ok: true });
  });
  it("hides inactive", () => {
    expect(optionAvailability({ ...base, isActive: false }, today)).toEqual({
      ok: false,
      reason: "inactive",
    });
  });
  it("respects UB date range (inclusive)", () => {
    expect(
      optionAvailability({ ...base, visibleFrom: "2026-12-17" }, today),
    ).toEqual({ ok: false, reason: "not_yet" });
    expect(
      optionAvailability({ ...base, visibleTo: "2026-12-15" }, today),
    ).toEqual({ ok: false, reason: "ended" });
    expect(
      optionAvailability(
        { ...base, visibleFrom: today, visibleTo: today },
        today,
      ),
    ).toEqual({ ok: true });
  });
  it("hides sold out", () => {
    expect(optionAvailability({ ...base, available: 0 }, today)).toEqual({
      ok: false,
      reason: "sold_out",
    });
  });
});

describe("toPackagingOption", () => {
  it("clamps available at 0", () => {
    const o = toPackagingOption({
      id: "a",
      name: "Шинэ жилийн боолт",
      image_url: null,
      price: 7900,
      unit_cost: 3200,
      on_hand: 2,
      reserved: 2,
      low_threshold: 5,
      is_seasonal: true,
      visible_from: null,
      visible_to: null,
      is_active: true,
      sort: 0,
      updated_at: "2026-12-16T00:00:00Z",
    });
    expect(o.available).toBe(0);
    expect(o.unitCost).toBe(3200);
  });
});

describe("packagingStockStatus", () => {
  it("labels out / low / ok", () => {
    expect(packagingStockStatus({ available: 0, lowThreshold: 5 }).tone).toBe(
      "out",
    );
    expect(packagingStockStatus({ available: 5, lowThreshold: 5 })).toEqual({
      text: "Цөөхөн · 5",
      tone: "low",
    });
    expect(packagingStockStatus({ available: 60, lowThreshold: 5 })).toEqual({
      text: "60",
      tone: "ok",
    });
  });
});
