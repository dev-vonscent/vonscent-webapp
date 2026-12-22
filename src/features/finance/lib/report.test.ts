import { describe, expect, it } from "vitest";
import {
  financeReportLines,
  isMonthKey,
  monthLabel,
  monthRange,
  productProfits,
  shiftMonth,
  signedPrice,
  type FinanceReport,
} from "./report";

const base: FinanceReport = {
  sales: 1_000_000,
  qpayFee: 10_000,
  refundFee: 0,
  shippingPaid: 80_000,
  deliveryCost: 96_000,
  revenue: 974_000,
  goodsCost: 400_000,
  materialCost: 30_000,
  marketing: {
    pointsGranted: 20_000,
    pointsSpent: 5_000,
    points: [],
    coupon: 15_000,
    prizeCost: 3_000,
    total: 33_000,
  },
  salary: { pct: 12, auto: 116_880, manual: 200_000, total: 316_880 },
  ads: 100_000,
  software: 70_000,
  sms: 4_000,
  other: 0,
  expenses: [],
  variableCost: 463_000,
  fixedCost: 490_880,
  profit: 574_000,
  netProfit: 20_120,
  potentialProfit: 53_120,
  saleOrders: 12,
  refundOrders: 0,
  deliveries: { orders: 12, returns: 0, redeliveries: 0, total: 12 },
};

describe("сар", () => {
  it("isMonthKey", () => {
    expect(isMonthKey("2026-12")).toBe(true);
    expect(isMonthKey("2026-13")).toBe(false);
    expect(isMonthKey("2026-1")).toBe(false);
    expect(isMonthKey(undefined)).toBe(false);
  });

  it("shiftMonth жилийн хил давна", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });

  it("monthLabel", () => {
    expect(monthLabel("2026-11")).toBe("2026 оны 11-р сар");
  });

  it("monthRange — УБ-ын 00:00-ээс дараагийн сарын 1 хүртэл (exclusive)", () => {
    const r = monthRange("2026-02");
    expect(r.from).toBe("2026-02-01T00:00:00+08:00");
    expect(r.to).toBe("2026-02-28T16:00:00.000Z");
  });
});

describe("financeReportLines", () => {
  it("total мөр бүр өмнөх total + дунд мөрүүдийн нийлбэр", () => {
    const lines = financeReportLines(base);
    let running = 0;
    for (const l of lines) {
      if (l.total) {
        if (l.label !== "Борлуулалт") expect(l.amount).toBe(running);
        running = l.amount;
      } else {
        running += l.amount;
      }
    }
    // Боломжит = Цэвэр + Маркетинг (note мөр).
    expect(lines.at(-1)!.amount).toBe(base.netProfit + base.marketing.total);
  });

  it("буцаалтын шимтгэлгүй бол мөр нэмэгдэхгүй", () => {
    const labels = financeReportLines(base).map((l) => l.label);
    expect(labels).not.toContain("Буцаалтаас суутгасан шимтгэл");
    expect(
      financeReportLines({
        ...base,
        refundFee: 500,
        revenue: base.revenue + 500,
      }).map((l) => l.label),
    ).toContain("Буцаалтаас суутгасан шимтгэл");
  });
});

describe("productProfits — слайд 12-ийн жишээ", () => {
  it("Sauvage: 335к − 300к = 35к, 11.7% / 10.4%", () => {
    const rows = [
      { ml: 2, qty: 5, revenue: 75_000, cost: 50_000 },
      { ml: 5, qty: 4, revenue: 120_000, cost: 100_000 },
      { ml: 10, qty: 1, revenue: 50_000, cost: 50_000 },
      { ml: 20, qty: 1, revenue: 90_000, cost: 100_000 },
    ].map((r) => ({ productId: "s", brand: "Dior", name: "Sauvage", ...r }));
    const [p] = productProfits(rows);
    expect(p.ml).toBe(60);
    expect(p.revenue).toBe(335_000);
    expect(p.cost).toBe(300_000);
    expect(p.profit).toBe(35_000);
    expect(p.markupPct).toBe(11.7);
    expect(p.marginPct).toBe(10.4);
    expect(p.sizes.map((s) => s.ml)).toEqual([2, 5, 10, 20]);
  });

  it("ашгаар эрэмбэлж, бүрэн буцаагдсан барааг хасна", () => {
    const out = productProfits([
      {
        productId: "a",
        brand: "A",
        name: "a",
        ml: 5,
        qty: 1,
        revenue: 10,
        cost: 9,
      },
      {
        productId: "b",
        brand: "B",
        name: "b",
        ml: 5,
        qty: 1,
        revenue: 10,
        cost: 1,
      },
      {
        productId: "c",
        brand: "C",
        name: "c",
        ml: 5,
        qty: 0,
        revenue: 0,
        cost: 0,
      },
    ]);
    expect(out.map((p) => p.productId)).toEqual(["b", "a"]);
  });
});

describe("signedPrice", () => {
  it("сөрөг дүнд хасах тэмдэг (−), зураас биш", () => {
    expect(signedPrice(-6502)).toBe("−6,502₮");
  });
  it("0 ба −0 тэмдэггүй", () => {
    expect(signedPrice(0)).toBe("0₮");
    expect(signedPrice(-0)).toBe("0₮");
    expect(signedPrice(-0, true)).toBe("0₮");
  });
  it("plus үед эерэг нь «+»", () => {
    expect(signedPrice(2000, true)).toBe("+2,000₮");
    expect(signedPrice(2000)).toBe("2,000₮");
    expect(signedPrice(-165_434, true)).toBe("−165,434₮");
  });
});
