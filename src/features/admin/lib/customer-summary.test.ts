import { describe, expect, it } from "vitest";
import {
  groupLedger,
  ledgerKindOf,
  monthlySpend,
  orderItemParts,
  summarizeCustomer,
  tasteProfile,
} from "./customer-summary";

const NOW = new Date("2026-12-23T00:00:00Z");

function order(
  created_at: string,
  status: string,
  payment_status: string,
  total: number,
  return_requested_at: string | null = null,
) {
  return { created_at, status, payment_status, total, return_requested_at };
}

describe("summarizeCustomer", () => {
  it("excludes cancelled-but-paid orders from spend, like the tier", () => {
    const s = summarizeCustomer(
      [
        order("2026-12-20T00:00:00Z", "delivered", "paid", 100_000),
        order("2026-12-10T00:00:00Z", "cancelled", "paid", 50_000),
        order("2026-12-05T00:00:00Z", "cancelled", "unpaid", 30_000),
        order("2026-12-21T00:00:00Z", "pending", "unpaid", 20_000),
      ],
      NOW,
    );
    expect(s.spend).toBe(100_000);
    expect(s.total).toBe(4);
    expect(s.paid).toBe(1);
    expect(s.cancelled).toBe(2);
    expect(s.awaitingRefund).toBe(1);
    expect(s.unpaid).toBe(1);
    expect(s.lastOrderAt).toBe("2026-12-21T00:00:00Z");
    expect(s.segment).toBe("new");
  });

  it("segments by paid orders and recency", () => {
    expect(summarizeCustomer([], NOW).segment).toBe("none");
    expect(
      summarizeCustomer(
        [
          order("2026-12-01T00:00:00Z", "delivered", "paid", 1),
          order("2026-11-01T00:00:00Z", "delivered", "paid", 1),
        ],
        NOW,
      ).segment,
    ).toBe("repeat");
    expect(
      summarizeCustomer(
        [order("2026-08-01T00:00:00Z", "delivered", "paid", 1)],
        NOW,
      ).segment,
    ).toBe("dormant");
  });

  it("counts return requests only on paid orders", () => {
    const s = summarizeCustomer(
      [
        order("2026-12-01T00:00:00Z", "delivered", "paid", 1, "2026-12-02"),
        order("2026-12-01T00:00:00Z", "cancelled", "refunded", 1, "2026-12-02"),
      ],
      NOW,
    );
    expect(s.returnRequested).toBe(1);
  });
});

describe("groupLedger", () => {
  const row = (id: string, reason: string, delta: number, at = id) => ({
    id,
    reason,
    delta,
    created_at: at,
  });

  it("collapses a run of 3+ spin rows and keeps the rest", () => {
    const out = groupLedger([
      row("9", "earn", 500),
      row("8", "spin_cost", -1000),
      row("7", "spin", 3000),
      row("6", "spin_cost", -1000),
      row("5", "spin_cost", -1000),
      row("4", "redeem", -200),
    ]);
    expect(out.map((e) => e.kind)).toEqual(["row", "spins", "row"]);
    const g = out[1];
    if (g.kind !== "spins") throw new Error("expected spins");
    expect(g).toMatchObject({
      spins: 3,
      cost: -3000,
      wins: 1,
      won: 3000,
      net: 0,
      from: "5",
      to: "8",
    });
  });

  it("leaves short spin runs as plain rows", () => {
    const out = groupLedger([
      row("2", "spin_cost", -1000),
      row("1", "spin", 500),
    ]);
    expect(out.map((e) => e.kind)).toEqual(["row", "row"]);
  });
});

describe("orderItemParts", () => {
  const item = (over: Partial<import("./customer-summary").SummaryItem>) => ({
    order_id: "o1",
    line_kind: "perfume" as const,
    product_id: "p1",
    product_name: "Sauvage",
    brand: "Dior",
    ml: 5,
    qty: 1,
    collection_id: null,
    collection_name: null,
    is_gift: false,
    is_sample: false,
    ...over,
  });

  it("formats singles, collapses bundle members and skips gifts", () => {
    expect(
      orderItemParts([
        item({ qty: 2 }),
        item({
          collection_id: "c1",
          collection_name: "Winter",
          ml: 10,
          product_name: "A",
        }),
        item({
          collection_id: "c1",
          collection_name: "Winter",
          ml: 10,
          product_name: "B",
        }),
        item({ is_gift: true, product_name: "Gift" }),
        item({ line_kind: "gift_card", ml: null }),
      ]),
    ).toEqual(["Sauvage 5ml ×2", "Бэлгийн карт", "Багц: Winter 10ml"]);
  });

  it("builds a taste profile from paid orders only", () => {
    const t = tasteProfile(
      [
        item({ qty: 2 }),
        item({
          product_id: "p2",
          product_name: "Aventus",
          brand: "Creed",
          ml: 10,
        }),
        item({ order_id: "o2", product_id: "p3", brand: "Tom Ford" }),
        item({ collection_id: "c1", product_id: "p1", ml: 10 }),
        item({ is_sample: true, brand: "Sample" }),
      ],
      new Set(["o1"]),
    );
    expect(t.decants).toBe(4);
    expect(t.bundles).toBe(1);
    expect(t.brands[0]).toEqual({ name: "Dior", count: 3 });
    expect(t.brands.find((b) => b.name === "Tom Ford")).toBeUndefined();
    expect(t.sizes).toEqual([
      { ml: 5, count: 2 },
      { ml: 10, count: 2 },
    ]);
    expect(t.products).toEqual([{ name: "Sauvage", brand: "Dior", count: 3 }]);
  });
});

describe("ledgerKindOf", () => {
  it("buckets reasons", () => {
    expect(ledgerKindOf("earn")).toBe("order");
    expect(ledgerKindOf("spin_cost")).toBe("spin");
    expect(ledgerKindOf("admin_adjust")).toBe("admin");
    expect(ledgerKindOf("review")).toBe("other");
  });
});

describe("monthlySpend", () => {
  const now = new Date("2026-12-23T04:00:00Z");
  it("12 сар, УБ цагаар бүлэглэж зөвхөн төлсөн захиалгыг тоолно", () => {
    const rows = monthlySpend(
      [
        // УБ-д 12-р сарын 1 (UTC-д 11-р сар)
        {
          created_at: "2026-11-30T17:00:00Z",
          payment_status: "paid",
          status: "delivered",
          total: 100,
        },
        {
          created_at: "2026-11-10T00:00:00Z",
          payment_status: "paid",
          status: "delivered",
          total: 50,
        },
        {
          created_at: "2026-11-11T00:00:00Z",
          payment_status: "paid",
          status: "cancelled",
          total: 999,
        },
        {
          created_at: "2026-11-12T00:00:00Z",
          payment_status: "unpaid",
          status: "pending",
          total: 999,
        },
        {
          created_at: "2025-01-01T00:00:00Z",
          payment_status: "paid",
          status: "delivered",
          total: 999,
        },
      ],
      now,
    );
    expect(rows).toHaveLength(12);
    expect(rows[0].key).toBe("2026-01");
    expect(rows[11]).toMatchObject({
      key: "2026-12",
      month: 12,
      total: 100,
      orders: 1,
    });
    expect(rows[10]).toMatchObject({ key: "2026-11", total: 50, orders: 1 });
  });
});
