/**
 * Хямдралын үр дүн (арга хэмжээ / нэртэй хямдрал) — цэвэр тооцоо.
 *
 * Хоёр асуулт: (1) хямдралтай зарагдсан бараа хямдралгүй бол хэд болох
 * байсан, зөрүү нь хямдралд зарцуулсан мөнгө; (2) хямдралын үеийн захиалгын
 * тоо өмнөх ИЖИЛ урттай хугацааныхаас өөрчлөгдсөн үү. Хүргэлт, боолт, нэмэлт
 * бараа орохгүй — зөвхөн үнэртний мөр, төлөгдсөн захиалга.
 *
 * Дүгнэлт нь тоог л өгүүлбэр болгоно; «амжилттай» гэх үнэлгээ өгөхгүй
 * (улирлын нөлөөг энэ тоо ялгахгүй).
 */
import { formatPrice } from "@/lib/format";

const DAY_MS = 86_400_000;

export interface ResultWindow {
  /** ISO, inclusive. */
  from: string;
  /** ISO, exclusive. */
  to: string;
}

export interface ResultWindows {
  during: ResultWindow;
  before: ResultWindow;
  /** Хугацааны урт (хоног, бутархай байж болно). */
  days: number;
  /** Хямдрал явагдаж байгаа (төгсгөл нь одоо). */
  ongoing: boolean;
}

/**
 * Хямдралын хугацаа ба түүний өмнөх ижил урттай хугацаа. Явагдаж байгаа
 * бол өнгөрсөн хэсгийг л авна — 8 хоногийг 16 хоногтой харьцуулахгүй.
 * Эхлээгүй бол null.
 */
export function resultWindows(
  startsAt: string,
  endsAt: string,
  now: number,
): ResultWindows | null {
  const start = Date.parse(startsAt);
  const end = Math.min(Date.parse(endsAt), now);
  if (!(end > start)) return null;
  const len = end - start;
  return {
    during: { from: iso(start), to: iso(end) },
    before: { from: iso(start - len), to: iso(start) },
    days: len / DAY_MS,
    ongoing: Date.parse(endsAt) > now,
  };
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

/** Үнэртний нэг мөр (хямдралд хамаарах нь сервер талд шүүгдсэн). */
export interface ResultLine {
  orderId: string;
  qty: number;
  unitPrice: number;
  /** Хямдралгүй нэгж үнэ; хуучин (0189-өөс өмнөх) мөрөнд null. */
  basePrice: number | null;
}

export interface SalesTotals {
  /** Бодит зарагдсан дүн. */
  actual: number;
  /** Хямдралгүй бол болох байсан дүн. */
  fullPrice: number;
  /** Хямдралд зарцуулсан = fullPrice − actual. */
  discount: number;
  units: number;
  orders: number;
}

/**
 * Мөрүүдээс нийлбэр. `extraDiscount` — мөрөнд тусдаа бичигддэггүй хямдрал
 * (арга хэмжээний багцын хэмнэлт, `orders.sale_breakdown`-аас).
 */
export function salesTotals(
  lines: readonly ResultLine[],
  extraDiscount = 0,
): SalesTotals {
  let actual = 0;
  let lineDiscount = 0;
  let units = 0;
  const orders = new Set<string>();
  for (const l of lines) {
    actual += l.unitPrice * l.qty;
    if (l.basePrice != null && l.basePrice > l.unitPrice) {
      lineDiscount += (l.basePrice - l.unitPrice) * l.qty;
    }
    units += l.qty;
    orders.add(l.orderId);
  }
  const discount = lineDiscount + Math.max(extraDiscount, 0);
  return {
    actual,
    fullPrice: actual + discount,
    discount,
    units,
    orders: orders.size,
  };
}

export interface OrderCounts {
  before: number;
  during: number;
}

export interface SaleResults {
  windows: ResultWindows;
  sales: SalesTotals;
  orders: OrderCounts;
}

/** Хувийн өөрчлөлт; суурь 0 бол null. */
export function changePct(before: number, during: number): number | null {
  if (before <= 0) return null;
  return Math.round(((during - before) / before) * 100);
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : `${n}`;
}

/** «7 хоног», «7.5 хоног» — бүтэн хоногт бутархай бичихгүй. */
export function daysLabel(days: number): string {
  const r = Math.round(days * 10) / 10;
  return `${Number.isInteger(r) ? r : r.toFixed(1)} хоног`;
}

/**
 * Жижиг дүгнэлт: «Хямдралд 506,500₮ зарцуулсан. Захиалга өмнөх 7 хоногийнхоос
 * +1 (+1%). Нэмэгдсэн захиалга бүрт ≈ 506,500₮.»
 */
export function resultsSummary(r: SaleResults): string {
  const { sales, orders, windows } = r;
  if (sales.units === 0) {
    return windows.ongoing
      ? "Хямдралтай бараа одоогоор зарагдаагүй байна."
      : "Хямдралтай бараа зарагдаагүй.";
  }
  const parts = [`Хямдралд ${formatPrice(sales.discount)} зарцуулсан.`];
  const delta = orders.during - orders.before;
  const span = `өмнөх ${daysLabel(windows.days)}ийнхоос`;
  if (delta === 0) {
    parts.push(`Захиалгын тоо ${span} өөрчлөгдөөгүй.`);
  } else {
    const pct = changePct(orders.before, orders.during);
    parts.push(
      `Захиалга ${span} ${signed(delta)}${pct == null ? "" : ` (${signed(pct)}%)`}.`,
    );
  }
  if (delta > 0 && sales.discount > 0) {
    parts.push(
      `Нэмэгдсэн захиалга бүрт ≈ ${formatPrice(sales.discount / delta)}.`,
    );
  } else if (sales.discount > 0) {
    parts.push("Нийт захиалга нэмэгдээгүй.");
  }
  return parts.join(" ");
}
