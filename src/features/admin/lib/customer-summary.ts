import { lifetimeSpendOf } from "@/features/tiers/lib";
import { CUSTOMER_DORMANT_DAYS } from "@/lib/constants";

type SummaryOrder = {
  created_at: string;
  status: string;
  payment_status: string;
  total: number;
  return_requested_at?: string | null;
};

export type CustomerSegment = "none" | "new" | "repeat" | "dormant";

export const CUSTOMER_SEGMENT_LABEL: Record<CustomerSegment, string> = {
  none: "Захиалаагүй",
  new: "Шинэ",
  repeat: "Давтан захиалагч",
  dormant: `${CUSTOMER_DORMANT_DAYS}+ хоног идэвхгүй`,
};

export interface CustomerSummary {
  total: number;
  /** Төлсөн, цуцлагдаагүй — tier-ийн `lifetimeSpendOf`-той ижил шүүлтүүр. */
  paid: number;
  cancelled: number;
  /** Цуцлагдсан ч мөнгө нь буцаагдаагүй — админ гараар шилжүүлэх ёстой. */
  awaitingRefund: number;
  /** Цуцлагдаагүй, төлөгдөөгүй (QPay / шилжүүлэг хүлээж буй). */
  unpaid: number;
  returnRequested: number;
  /** «Нийт зарцуулсан» — tier-ийн badge-тэй яг ижил тоо. */
  spend: number;
  lastOrderAt: string | null;
  segment: CustomerSegment;
}

/**
 * Хэрэглэгчийн хуудасны тоонууд. «Нийт зарцуулсан» өмнө нь цуцлагдсан ч
 * төлөгдсөн (буцаалт хүлээж буй) захиалгыг оруулдаг байсан тул tier-ийн
 * badge-тэй зөрдөг байв — одоо хоёулаа `lifetimeSpendOf`-оос.
 */
export function summarizeCustomer(
  orders: readonly SummaryOrder[],
  now: Date,
): CustomerSummary {
  const paidOrders = orders.filter(
    (o) => o.payment_status === "paid" && o.status !== "cancelled",
  );
  const lastPaid = paidOrders.reduce<string | null>(
    (max, o) => (max === null || o.created_at > max ? o.created_at : max),
    null,
  );
  const lastOrderAt = orders.reduce<string | null>(
    (max, o) => (max === null || o.created_at > max ? o.created_at : max),
    null,
  );

  let segment: CustomerSegment = "none";
  if (lastPaid) {
    const days = (now.getTime() - new Date(lastPaid).getTime()) / 86_400_000;
    segment =
      days > CUSTOMER_DORMANT_DAYS
        ? "dormant"
        : paidOrders.length >= 2
          ? "repeat"
          : "new";
  }

  return {
    total: orders.length,
    paid: paidOrders.length,
    cancelled: orders.filter((o) => o.status === "cancelled").length,
    awaitingRefund: orders.filter(
      (o) => o.status === "cancelled" && o.payment_status === "paid",
    ).length,
    unpaid: orders.filter(
      (o) => o.status !== "cancelled" && o.payment_status === "unpaid",
    ).length,
    returnRequested: orders.filter(
      (o) => o.return_requested_at && o.payment_status === "paid",
    ).length,
    spend: lifetimeSpendOf(orders),
    lastOrderAt,
    segment,
  };
}

type LedgerLike = {
  id: string;
  reason: string;
  delta: number;
  created_at: string;
};

export type LedgerEntry<T extends LedgerLike> =
  | { kind: "row"; row: T }
  | {
      kind: "spins";
      key: string;
      rows: T[];
      spins: number;
      cost: number;
      wins: number;
      won: number;
      net: number;
      /** Хамгийн эртний / хамгийн сүүлийн мөрийн огноо. */
      from: string;
      to: string;
    };

const SPIN_REASONS = new Set(["spin", "spin_cost"]);
/** Үүнээс цөөн дараалсан хүрдний мөрийг бүлэглэхгүй — нэгтгэх нь илүү төвөгтэй. */
const MIN_SPIN_RUN = 3;

/**
 * Дараалсан хүрдний мөрүүдийг (`spin_cost` / `spin`) нэг мөр болгоно. Нэг
 * хэрэглэгч хоёр минутад 20+ удаа эргүүлэхэд «Хүрд эргүүлсэн −1,000» гэсэн
 * ижил мөрүүд түүхийг бүхэлд нь эзэлж, захиалгын гүйлгээ харагдахгүй болдог
 * байв. Мөрүүд аль хэдийн шинээс хуучин руу эрэмбэлэгдсэн гэж үзнэ.
 */
export function groupLedger<T extends LedgerLike>(
  rows: readonly T[],
): LedgerEntry<T>[] {
  const out: LedgerEntry<T>[] = [];
  let run: T[] = [];

  const flush = () => {
    if (run.length >= MIN_SPIN_RUN) {
      const costRows = run.filter((r) => r.reason === "spin_cost");
      const winRows = run.filter((r) => r.reason === "spin");
      out.push({
        kind: "spins",
        key: run[0].id,
        rows: run,
        spins: costRows.length,
        cost: costRows.reduce((s, r) => s + r.delta, 0),
        wins: winRows.length,
        won: winRows.reduce((s, r) => s + r.delta, 0),
        net: run.reduce((s, r) => s + r.delta, 0),
        from: run[run.length - 1].created_at,
        to: run[0].created_at,
      });
    } else {
      for (const row of run) out.push({ kind: "row", row });
    }
    run = [];
  };

  for (const row of rows) {
    if (SPIN_REASONS.has(row.reason)) {
      run.push(row);
    } else {
      flush();
      out.push({ kind: "row", row });
    }
  }
  flush();
  return out;
}

/** Захиалгын мөрийн хэрэгцээт хэсэг — товч жагсаалт ба амтын профайлд. */
export interface SummaryItem {
  order_id: string;
  line_kind: "perfume" | "extra" | "gift_card";
  product_id: string | null;
  product_name: string;
  brand: string;
  ml: number | null;
  qty: number;
  collection_id: string | null;
  collection_name: string | null;
  is_gift: boolean;
  is_sample: boolean;
}

/**
 * Захиалгын мөрүүдийг «Sauvage 5ml ×2 · Багц: Winter 10ml» гэх мэт товч
 * хэсгүүд болгоно. Бэлэг, sample-ийг алгасна; багцын гишүүдийг багцын нэрээр
 * нэг хэсэг болгоно.
 */
export function orderItemParts(items: readonly SummaryItem[]): string[] {
  const parts: string[] = [];
  const bundles = new Map<string, { name: string; ml: number | null }>();
  for (const i of items) {
    if (i.is_gift || i.is_sample) continue;
    if (i.collection_id) {
      if (!bundles.has(i.collection_id))
        bundles.set(i.collection_id, {
          name: i.collection_name ?? "Багц",
          ml: i.ml,
        });
      continue;
    }
    const ml = i.line_kind === "perfume" && i.ml ? ` ${i.ml}ml` : "";
    const qty = i.qty > 1 ? ` ×${i.qty}` : "";
    parts.push(
      i.line_kind === "gift_card"
        ? "Бэлгийн карт"
        : `${i.product_name}${ml}${qty}`,
    );
  }
  for (const b of bundles.values())
    parts.push(`Багц: ${b.name}${b.ml ? ` ${b.ml}ml` : ""}`);
  return parts;
}

export interface TasteProfile {
  /** Хамгийн их авсан брэндүүд (ширхэгээр), дээд тал нь 5. */
  brands: { name: string; count: number }[];
  /** ml бүрийн ширхэг — ML_SIZES-ийн дарааллаар, 0-ийг алгасна. */
  sizes: { ml: number; count: number }[];
  /** Хамгийн их давтан авсан үнэртэн, дээд тал нь 3. */
  products: { name: string; brand: string; count: number }[];
  /** Нийт декант (ширхэг) — багцын гишүүдийг оролцуулна. */
  decants: number;
  bundles: number;
}

/**
 * Төлсөн, цуцлагдаагүй захиалгын үнэртний мөрүүдээс «юу дуртай вэ» гэдгийг
 * гаргана. Бэлэг / sample (үнэгүй өгсөн) тооцохгүй.
 */
export function tasteProfile(
  items: readonly SummaryItem[],
  paidOrderIds: ReadonlySet<string>,
): TasteProfile {
  const brands = new Map<string, number>();
  const sizes = new Map<number, number>();
  const products = new Map<
    string,
    { name: string; brand: string; count: number }
  >();
  const bundleKeys = new Set<string>();
  let decants = 0;

  for (const i of items) {
    if (!paidOrderIds.has(i.order_id)) continue;
    if (i.line_kind !== "perfume" || i.is_gift || i.is_sample) continue;
    const n = Math.max(i.qty, 1);
    decants += n;
    if (i.brand) brands.set(i.brand, (brands.get(i.brand) ?? 0) + n);
    if (i.ml) sizes.set(i.ml, (sizes.get(i.ml) ?? 0) + n);
    if (i.collection_id) bundleKeys.add(`${i.order_id}:${i.collection_id}`);
    const key = i.product_id ?? `${i.brand}|${i.product_name}`;
    const p = products.get(key) ?? {
      name: i.product_name,
      brand: i.brand,
      count: 0,
    };
    p.count += n;
    products.set(key, p);
  }

  const desc = <T extends { count: number }>(a: T, b: T) => b.count - a.count;
  return {
    brands: [...brands]
      .map(([name, count]) => ({ name, count }))
      .sort(desc)
      .slice(0, 5),
    sizes: [...sizes]
      .map(([ml, count]) => ({ ml, count }))
      .sort((a, b) => a.ml - b.ml),
    products: [...products.values()]
      .filter((p) => p.count > 1)
      .sort(desc)
      .slice(0, 3),
    decants,
    bundles: bundleKeys.size,
  };
}

/** V point түүхийн шүүлтүүр. */
export const LEDGER_KINDS = ["all", "order", "spin", "admin", "other"] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];

export const LEDGER_KIND_LABEL: Record<LedgerKind, string> = {
  all: "Бүгд",
  order: "Захиалга",
  spin: "Хүрд",
  admin: "Админ",
  other: "Бусад",
};

const ORDER_REASONS = new Set([
  "earn",
  "redeem",
  "cancel_reverse",
  "cancel_pending",
]);

export function ledgerKindOf(reason: string): Exclude<LedgerKind, "all"> {
  if (ORDER_REASONS.has(reason)) return "order";
  if (SPIN_REASONS.has(reason)) return "spin";
  if (reason === "admin_adjust") return "admin";
  return "other";
}

/** УБ (UTC+8) цагийн «2026-11» түлхүүр. */
function ubMonthKey(t: number): string {
  const d = new Date(t + 8 * 3_600_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export interface MonthSpend {
  /** «2026-11» */
  key: string;
  /** Сарын дугаар 1–12. */
  month: number;
  total: number;
  orders: number;
}

/**
 * Сүүлийн `months` сарын төлсөн (цуцлаагүй) захиалгын дүн — хамгийн хуучнаас
 * одоог хүртэл. Худалдан авалтын хэмнэлийг (тогтмол уу, нэг удаа уу) харуулна.
 */
export function monthlySpend(
  orders: readonly {
    created_at: string;
    payment_status: string;
    status: string;
    total: number;
  }[],
  now: Date,
  months = 12,
): MonthSpend[] {
  const ub = new Date(now.getTime() + 8 * 3_600_000);
  const out: MonthSpend[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(ub.getUTCFullYear(), ub.getUTCMonth() - i, 1));
    out.push({
      key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`,
      month: d.getUTCMonth() + 1,
      total: 0,
      orders: 0,
    });
  }
  const byKey = new Map(out.map((m) => [m.key, m]));
  for (const o of orders) {
    if (o.payment_status !== "paid" || o.status === "cancelled") continue;
    const m = byKey.get(ubMonthKey(new Date(o.created_at).getTime()));
    if (m) {
      m.total += o.total;
      m.orders += 1;
    }
  }
  return out;
}
