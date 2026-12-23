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
  repeat: "Давтан",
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
