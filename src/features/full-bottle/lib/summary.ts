import { addDaysKey, ubDateKey } from "@/features/admin/lib/date-range";
import type { FbAdminData, FbLedgerEntry, FbPosition, FbSale } from "../types";

/** Дараалалд байгаа (зарагдаагүй, цуцлагдаагүй) оролцоо. */
export const isQueued = (p: FbPosition) =>
  p.status === "waiting" || p.status === "ordered";

/** Бараа бүрийн дараалал seq-ээр (эхнийх нь дараагийн зарагдахад авна). */
export function queuesByOffering(positions: FbPosition[]) {
  const map = new Map<string, FbPosition[]>();
  for (const p of positions) {
    if (!isQueued(p)) continue;
    const list = map.get(p.offeringId) ?? [];
    list.push(p);
    map.set(p.offeringId, list);
  }
  for (const list of map.values()) list.sort((a, b) => a.seq - b.seq);
  return map;
}

/**
 * Бараа × оролцогч → дараалалд байгаа ширхэг (танилцуулгын слайд 5-ын
 * «voscent / A / J / T» баганууд).
 */
export function holdings(queue: FbPosition[]) {
  const out = new Map<string, number>();
  for (const p of queue)
    out.set(p.participantId, (out.get(p.participantId) ?? 0) + 1);
  return out;
}

export interface ParticipantStats {
  queued: number;
  invested: number;
  deposited: number;
  profit: number;
  withdrawn: number;
}

/**
 * Оролцогч бүрийн дараалалд байгаа ширхэг, мөнгө ба бүх цаг үеийн ашиг,
 * татсан дүн (`totals` — SQL нийлбэр, ачаалсан гүйлгээний хязгаараас үл
 * хамаарна).
 */
export function participantStats(data: FbAdminData) {
  const out = new Map<string, ParticipantStats>();
  for (const p of data.participants) {
    const t = data.totals[p.id];
    out.set(p.id, {
      queued: 0,
      invested: 0,
      deposited: t?.deposited ?? 0,
      profit: t?.profit ?? 0,
      withdrawn: t?.withdrawn ?? 0,
    });
  }
  for (const p of data.positions) {
    const s = out.get(p.participantId);
    if (!s || !isQueued(p)) continue;
    s.queued += 1;
    s.invested += p.principal;
  }
  return out;
}

/** Тоймын шүүлтүүр: ISO хил (`to` exclusive), оролцогч. Хоосон = бүгд. */
export interface OverviewFilter {
  from?: string;
  to?: string;
  participantId?: string;
}

const within = (iso: string, f: OverviewFilter) =>
  (!f.from || iso >= f.from) && (!f.to || iso < f.to);

/** Оролцогч бүрийн хугацаан дахь цэнэглэлт, ашиг, татсан (ledger-ээс). */
export interface ParticipantPeriod {
  deposited: number;
  profit: number;
  withdrawn: number;
  /** Дараалалд орсон (balance-аас хасагдсан) − цуцалж буцсан. */
  joined: number;
}

export function participantPeriod(
  ledger: FbLedgerEntry[],
  f: OverviewFilter,
): Map<string, ParticipantPeriod> {
  const out = new Map<string, ParticipantPeriod>();
  for (const l of ledger) {
    if (!within(l.createdAt, f)) continue;
    if (f.participantId && l.participantId !== f.participantId) continue;
    const r = out.get(l.participantId) ?? {
      deposited: 0,
      profit: 0,
      withdrawn: 0,
      joined: 0,
    };
    if (l.kind === "deposit") r.deposited += l.amount;
    else if (l.kind === "profit") r.profit += l.amount;
    else if (l.kind === "withdrawal") r.withdrawn -= l.amount;
    else if (
      l.kind === "join" ||
      l.kind === "reinvest" ||
      l.kind === "cancel_refund"
    )
      r.joined -= l.amount;
    out.set(l.participantId, r);
  }
  return out;
}

/** Бараа бүрийн хугацаан дахь борлуулалт — аль бараа их зарагдаж байна. */
export interface OfferingSales {
  offeringId: string;
  units: number;
  revenue: number;
  /** Оролцогчдод олгосон ашиг. */
  profit: number;
}

export function offeringSales(
  sales: FbSale[],
  f: OverviewFilter,
): OfferingSales[] {
  const out = new Map<string, OfferingSales>();
  for (const s of sales) {
    if (!within(s.soldAt, f)) continue;
    if (f.participantId && s.participantId !== f.participantId) continue;
    const r = out.get(s.offeringId) ?? {
      offeringId: s.offeringId,
      units: 0,
      revenue: 0,
      profit: 0,
    };
    r.units += 1;
    r.revenue += s.soldPrice;
    r.profit += s.profit;
    out.set(s.offeringId, r);
  }
  return [...out.values()].sort(
    (a, b) => b.units - a.units || b.revenue - a.revenue,
  );
}

/** Дарааллын мөрийг нэг байраар дээш (−1) / доош (+1) — хязгаараас гарвал хэвээр. */
export function moveItem<T>(
  list: readonly T[],
  index: number,
  delta: -1 | 1,
): T[] {
  const to = index + delta;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length)
    return [...list];
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** Хоёр id-ийн жагсаалт ижил дараалалтай эсэх. */
export const sameOrder = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, i) => id === b[i]);

/** Сүүлийн `months` сарын ашиг (УБ-ын цагаар), хоосон сар 0. */
export function monthlyProfit(
  ledger: FbLedgerEntry[],
  participantId: string,
  now: Date = new Date(),
  months = 12,
): { key: string; profit: number }[] {
  let cur = `${ubDateKey(now).slice(0, 7)}-01`;
  const keys: string[] = [];
  for (let i = 0; i < months; i++) {
    keys.unshift(cur.slice(0, 7));
    cur = `${addDaysKey(cur, -1).slice(0, 7)}-01`;
  }
  const sums = new Map(keys.map((k) => [k, 0]));
  for (const l of ledger) {
    if (l.participantId !== participantId || l.kind !== "profit") continue;
    const k = ubDateKey(new Date(l.createdAt)).slice(0, 7);
    if (sums.has(k)) sums.set(k, sums.get(k)! + l.amount);
  }
  return keys.map((key) => ({ key, profit: sums.get(key)! }));
}

/** Оролцогчийн зарагдсан оролцоо бараагаар: хэдэн ширхэг, оруулсан, ашиг. */
export function profitByOffering(sales: FbSale[], participantId: string) {
  const out = new Map<
    string,
    { offeringId: string; units: number; principal: number; profit: number }
  >();
  for (const s of sales) {
    if (s.participantId !== participantId) continue;
    const r = out.get(s.offeringId) ?? {
      offeringId: s.offeringId,
      units: 0,
      principal: 0,
      profit: 0,
    };
    r.units += 1;
    r.principal += s.principal;
    r.profit += s.profit;
    out.set(s.offeringId, r);
  }
  return [...out.values()].sort((a, b) => b.profit - a.profit);
}
