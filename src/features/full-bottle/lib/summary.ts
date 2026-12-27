import { ubDateKey } from "@/features/admin/lib/date-range";
import type { FbAdminData, FbPosition } from "../types";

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
  for (const p of queue) out.set(p.participantId, (out.get(p.participantId) ?? 0) + 1);
  return out;
}

export interface ParticipantStats {
  queued: number;
  invested: number;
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

export interface Overview {
  /** Оролцогчдын balance-ийн нийлбэр — тэдэнд өгөх ёстой мөнгө. */
  balances: number;
  /** Дараалалд түгжигдсэн үндсэн мөнгө. */
  queuedMoney: number;
  queuedUnits: number;
  monthUnits: number;
  monthProfit: number;
  totalProfit: number;
  /** Дараалал хоосон үед зарагдсан (оролцогчгүй) ширхэг — энэ сард. */
  monthUnmatched: number;
}

export function overview(data: FbAdminData, now: Date = new Date()): Overview {
  const month = ubDateKey(now).slice(0, 7);
  const queued = data.positions.filter(isQueued);
  const monthSales = data.sales.filter(
    (s) => ubDateKey(new Date(s.soldAt)).slice(0, 7) === month,
  );
  return {
    balances: data.participants.reduce((n, p) => n + p.balance, 0),
    queuedMoney: queued.reduce((n, p) => n + p.principal, 0),
    queuedUnits: queued.length,
    monthUnits: monthSales.filter((s) => s.positionId).length,
    monthProfit: monthSales.reduce((n, s) => n + s.profit, 0),
    totalProfit: Object.values(data.totals).reduce((n, t) => n + t.profit, 0),
    monthUnmatched: monthSales.filter((s) => !s.positionId).length,
  };
}
