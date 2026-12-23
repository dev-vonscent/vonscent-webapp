import { describe, expect, it } from "vitest";
import {
  changePct,
  daysLabel,
  resultWindows,
  resultsSummary,
  salesTotals,
  type SaleResults,
} from "./lib";

const H = 3_600_000;
const D = 24 * H;

describe("resultWindows", () => {
  const start = "2026-12-15T16:00:00.000Z"; // 12/16 00:00 УБ
  const end = "2026-12-31T16:00:00.000Z";

  it("returns null before the sale starts", () => {
    expect(resultWindows(start, end, Date.parse(start) - 1)).toBeNull();
  });

  it("uses only the elapsed part of an ongoing sale, mirrored before it", () => {
    const now = Date.parse(start) + 7 * D;
    const w = resultWindows(start, end, now)!;
    expect(w.ongoing).toBe(true);
    expect(w.days).toBe(7);
    expect(w.during).toEqual({ from: start, to: new Date(now).toISOString() });
    expect(w.before).toEqual({
      from: "2026-12-08T16:00:00.000Z",
      to: start,
    });
  });

  it("uses the full span once ended", () => {
    const w = resultWindows(start, end, Date.parse(end) + 5 * D)!;
    expect(w.ongoing).toBe(false);
    expect(w.days).toBe(16);
    expect(w.before.from).toBe("2026-11-29T16:00:00.000Z");
  });
});

describe("salesTotals", () => {
  it("sums actual, full price and discount per line × qty", () => {
    const t = salesTotals([
      { orderId: "a", qty: 2, unitPrice: 44_000, basePrice: 50_000 },
      { orderId: "a", qty: 1, unitPrice: 30_000, basePrice: 30_000 },
      { orderId: "b", qty: 1, unitPrice: 20_000, basePrice: null },
    ]);
    expect(t).toEqual({
      actual: 138_000,
      fullPrice: 150_000,
      discount: 12_000,
      units: 4,
      orders: 2,
    });
  });

  it("adds bundle savings that are not on the lines", () => {
    const t = salesTotals(
      [{ orderId: "a", qty: 1, unitPrice: 90_000, basePrice: null }],
      10_000,
    );
    expect(t.fullPrice).toBe(100_000);
    expect(t.discount).toBe(10_000);
  });
});

describe("summary helpers", () => {
  it("changePct rounds and skips a zero base", () => {
    expect(changePct(70, 71)).toBe(1);
    expect(changePct(0, 5)).toBeNull();
  });

  it("daysLabel drops .0", () => {
    expect(daysLabel(7)).toBe("7 хоног");
    expect(daysLabel(7.54)).toBe("7.5 хоног");
  });

  const base = (over: Partial<SaleResults> = {}): SaleResults => ({
    windows: {
      during: { from: "", to: "" },
      before: { from: "", to: "" },
      days: 7,
      ongoing: true,
    },
    sales: {
      actual: 3_820_500,
      fullPrice: 4_327_000,
      discount: 506_500,
      units: 95,
      orders: 53,
    },
    orders: { before: 70, during: 71 },
    ...over,
  });

  it("states spend, order change and spend per extra order", () => {
    const s = resultsSummary(base());
    expect(s).toContain("506,500₮ зарцуулсан");
    expect(s).toContain("өмнөх 7 хоногийнхоос +1 (+1%)");
    expect(s).toContain("Нэмэгдсэн захиалга бүрт ≈ 506,500₮");
  });

  it("says orders did not grow when they fell", () => {
    const s = resultsSummary(base({ orders: { before: 70, during: 60 } }));
    expect(s).toContain("өмнөх 7 хоногийнхоос -10 (-14%)");
    expect(s).toContain("Нийт захиалга нэмэгдээгүй");
  });

  it("handles no discounted sales", () => {
    const r = base();
    r.sales = { actual: 0, fullPrice: 0, discount: 0, units: 0, orders: 0 };
    expect(resultsSummary(r)).toBe(
      "Хямдралтай бараа одоогоор зарагдаагүй байна.",
    );
  });
});
