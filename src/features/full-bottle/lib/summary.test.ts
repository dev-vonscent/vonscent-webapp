import { describe, expect, it } from "vitest";
import type { FbAdminData, FbLedgerEntry, FbPosition, FbSale } from "../types";
import {
  holdings,
  moveItem,
  monthlyProfit,
  offeringSales,
  profitByOffering,
  participantPeriod,
  participantStats,
  queuesByOffering,
  sameOrder,
} from "./summary";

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
          {
            id: "a",
            name: "A",
            phone: null,
            note: null,
            balance: 0,
            isActive: true,
            createdAt: "",
          },
        ],
        positions: [
          pos({ principal: 300 }),
          pos({ principal: 200, status: "sold" }),
        ],
        totals: { a: { deposited: 1000, withdrawn: 50, profit: 70 } },
      }),
    );
    expect(s.get("a")).toEqual({
      queued: 1,
      invested: 300,
      deposited: 1000,
      profit: 70,
      withdrawn: 50,
    });
  });
});

describe("participantPeriod / offeringSales", () => {
  const led = (over: Partial<FbLedgerEntry>): FbLedgerEntry => ({
    id: 1,
    participantId: "a",
    kind: "deposit",
    amount: 100,
    balanceAfter: 0,
    positionId: null,
    note: null,
    createdAt: "2026-12-10T00:00:00Z",
    ...over,
  });
  it("хугацаа, оролцогчоор шүүж нийлбэр", () => {
    const m = participantPeriod(
      [
        led({ amount: 1000 }),
        led({ kind: "profit", amount: 70 }),
        led({ kind: "withdrawal", amount: -50 }),
        led({ kind: "join", amount: -600 }),
        led({ amount: 999, createdAt: "2026-11-01T00:00:00Z" }),
        led({ participantId: "b", amount: 5 }),
      ],
      {
        from: "2026-12-01T00:00:00Z",
        to: "2027-01-01T00:00:00Z",
        participantId: "a",
      },
    );
    expect([...m.keys()]).toEqual(["a"]);
    expect(m.get("a")).toEqual({
      deposited: 1000,
      profit: 70,
      withdrawn: 50,
      joined: 600,
    });
  });
  it("их зарагдсан бараа эхэндээ", () => {
    const r = offeringSales(
      [
        sale({ offeringId: "x", soldPrice: 100, profit: 10 }),
        sale({ offeringId: "y", soldPrice: 50 }),
        sale({ offeringId: "y", soldPrice: 50 }),
      ],
      {},
    );
    expect(r.map((x) => [x.offeringId, x.units, x.revenue])).toEqual([
      ["y", 2, 100],
      ["x", 1, 100],
    ]);
  });
});

describe("moveItem / sameOrder", () => {
  it("мөрийг дээш, доош зөөнө", () => {
    expect(moveItem(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(moveItem(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
  });
  it("хязгаараас гарвал хэвээр", () => {
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });
  it("дараалал ижил эсэх", () => {
    expect(sameOrder(["a", "b"], ["a", "b"])).toBe(true);
    expect(sameOrder(["a", "b"], ["b", "a"])).toBe(false);
  });
});

describe("monthlyProfit / profitByOffering", () => {
  it("сүүлийн 12 сар, УБ-ын цагаар, зөвхөн ашиг", () => {
    const l = (over: Partial<FbLedgerEntry>): FbLedgerEntry => ({
      id: 1,
      participantId: "a",
      kind: "profit",
      amount: 10,
      balanceAfter: 0,
      positionId: null,
      note: null,
      createdAt: "2026-12-10T00:00:00Z",
      ...over,
    });
    const m = monthlyProfit(
      [
        l({}),
        // УБ-д 2027-01-01.
        l({ amount: 5, createdAt: "2026-12-31T17:00:00Z" }),
        l({ kind: "deposit", amount: 999 }),
        l({ participantId: "b", amount: 7 }),
      ],
      "a",
      new Date("2027-01-02T00:00:00Z"),
    );
    expect(m).toHaveLength(12);
    expect(m[0].key).toBe("2026-02");
    expect(m.slice(-2)).toEqual([
      { key: "2026-12", profit: 10 },
      { key: "2027-01", profit: 5 },
    ]);
  });
  it("бараагаар нийлүүлж, их ашигтай нь эхэндээ", () => {
    const r = profitByOffering(
      [
        sale({ offeringId: "x", principal: 100, profit: 10 }),
        sale({ offeringId: "y", principal: 200, profit: 20 }),
        sale({ offeringId: "y", principal: 200, profit: 20 }),
        sale({ offeringId: "z", participantId: "b", profit: 99 }),
      ],
      "a",
    );
    expect(r.map((x) => [x.offeringId, x.units, x.profit])).toEqual([
      ["y", 2, 40],
      ["x", 1, 10],
    ]);
  });
});
