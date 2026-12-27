import { describe, expect, it } from "vitest";
import type { FbAdminData, FbPosition, FbSale } from "../types";
import { holdings, overview, participantStats, queuesByOffering } from "./summary";

const pos = (over: Partial<FbPosition>): FbPosition => ({
  id: crypto.randomUUID(),
  seq: 1,
  offeringId: "o1",
  participantId: "a",
  principal: 100,
  profitBp: 1000,
  status: "waiting",
  reinvested: false,
  createdAt: "2026-12-01T00:00:00Z",
  orderedAt: null,
  soldAt: null,
  ...over,
});

const sale = (over: Partial<FbSale>): FbSale => ({
  id: crypto.randomUUID(),
  offeringId: "o1",
  positionId: "p",
  participantId: "a",
  soldPrice: 100,
  principal: 100,
  profit: 10,
  reinvested: false,
  source: "manual",
  orderNo: null,
  note: null,
  soldAt: "2026-12-10T04:00:00Z",
  ...over,
});

function data(over: Partial<FbAdminData>): FbAdminData {
  return {
    participants: [],
    offerings: [],
    positions: [],
    sales: [],
    ledger: [],
    priceHistory: [],
    variants: [],
    totals: {},
    ...over,
  };
}

describe("queuesByOffering", () => {
  it("зөвхөн дараалалд байгааг seq-ээр", () => {
    const q = queuesByOffering([
      pos({ seq: 3, participantId: "b" }),
      pos({ seq: 1, status: "ordered" }),
      pos({ seq: 2, status: "sold" }),
      pos({ seq: 4, status: "cancelled" }),
    ]);
    expect(q.get("o1")!.map((p) => p.seq)).toEqual([1, 3]);
  });
});

describe("holdings", () => {
  it("оролцогч бүрийн ширхэг", () => {
    const h = holdings([pos({}), pos({}), pos({ participantId: "b" })]);
    expect(h.get("a")).toBe(2);
    expect(h.get("b")).toBe(1);
  });
});

describe("participantStats", () => {
  it("дараалал + SQL нийлбэр", () => {
    const s = participantStats(
      data({
        participants: [
          { id: "a", name: "A", phone: null, note: null, isHouse: false, autoReinvest: true, balance: 0, isActive: true, createdAt: "" },
        ],
        positions: [pos({ principal: 300 }), pos({ principal: 200, status: "sold" })],
        totals: { a: { deposited: 1000, withdrawn: 50, profit: 70 } },
      }),
    );
    expect(s.get("a")).toEqual({ queued: 1, invested: 300, profit: 70, withdrawn: 50 });
  });
});

describe("overview", () => {
  it("энэ сар УБ-ын цагаар, оролцогчгүй борлуулалтыг тусад нь", () => {
    const o = overview(
      data({
        positions: [pos({ principal: 500 }), pos({ principal: 400, status: "ordered" })],
        sales: [
          sale({ profit: 10 }),
          // УБ-д 12-р сарын 1, UTC-д 11-р сарын 30.
          sale({ profit: 5, soldAt: "2026-11-30T17:00:00Z" }),
          sale({ profit: 99, soldAt: "2026-11-29T00:00:00Z" }),
          sale({ positionId: null, participantId: null, profit: 0 }),
        ],
        totals: { a: { deposited: 0, withdrawn: 0, profit: 114 } },
      }),
      new Date("2026-12-27T00:00:00Z"),
    );
    expect(o).toMatchObject({
      queuedMoney: 900,
      queuedUnits: 2,
      monthUnits: 2,
      monthProfit: 15,
      monthUnmatched: 1,
      totalProfit: 114,
    });
  });
});
