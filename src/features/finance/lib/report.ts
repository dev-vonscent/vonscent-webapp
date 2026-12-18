/**
 * Санхүүгийн тайлан v2 (0218, туг `finance_report`) — клиентийн «Тайлан
 * 11.11» танилцуулгын томьёо. Бүх тоог SQL (`admin_finance_report`) бодно;
 * энд зөвхөн сар, мөр, шошгыг нэг газар тогтооно.
 */

import { MONTH_NAMES, ubIso, ubIsoEnd } from "@/features/admin/lib/date-range";
import { formatPrice } from "@/lib/format";

/**
 * Тэмдэгтэй мөнгөн дүн: сөрөг бол «−» (хасах тэмдэг, зураас биш), `plus`
 * үед эерэг нь «+». 0 үргэлж тэмдэггүй — `-r.ads` г.м. −0 «-0₮» болохгүй.
 */
export function signedPrice(amount: number, plus = false): string {
  if (amount < 0) return `−${formatPrice(-amount)}`;
  if (amount > 0 && plus) return `+${formatPrice(amount)}`;
  return formatPrice(Math.abs(amount));
}

/** `YYYY-MM` — тайлан сараар (слайд 12: «сараар гаргана»). */
export type MonthKey = string;

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/u;

export function isMonthKey(v: unknown): v is MonthKey {
  return typeof v === "string" && MONTH_RE.test(v);
}

/** `2026-12` + n сар. */
export function shiftMonth(month: MonthKey, n: number): MonthKey {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** «2026 оны 12-р сар». */
export function monthLabel(month: MonthKey): string {
  const [y, m] = month.split("-").map(Number);
  return `${y} оны ${MONTH_NAMES[m - 1]}`;
}

/** УБ-ын сарын хил: `[эхний өдөр 00:00, дараагийн сарын 1 00:00)`. */
export function monthRange(month: MonthKey): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    from: ubIso(`${month}-01T00:00`)!,
    to: ubIsoEnd(`${month}-${String(last).padStart(2, "0")}T23:59`)!,
  };
}

/** `YYYY-MM` → тухайн сарын 1 (`finance_expenses.month_from`). */
export function monthStart(month: MonthKey): string {
  return `${month}-01`;
}

export interface PointFlow {
  reason: string;
  granted: number;
  spent: number;
}

export interface ExpenseLine {
  id: number;
  category: ExpenseCategory;
  label: string;
  note: string;
  monthFrom: string;
  monthTo: string | null;
  amount: number;
  /** Мужид хамрагдсан сарын тоо. */
  months: number;
  total: number;
}

/** Өртөггүй зарагдсан бараа (0231) — өртгийг нь оруулаагүй байх магадлалтай. */
export interface UnpricedLine {
  name: string;
  qty: number;
  revenue: number;
}

export interface FinanceReport {
  sales: number;
  qpayFee: number;
  refundFee: number;
  shippingPaid: number;
  deliveryCost: number;
  revenue: number;
  goodsCost: number;
  materialCost: number;
  marketing: {
    pointsGranted: number;
    pointsSpent: number;
    points: PointFlow[];
    coupon: number;
    prizeCost: number;
    total: number;
  };
  salary: { pct: number; auto: number; manual: number; total: number };
  ads: number;
  software: number;
  sms: number;
  other: number;
  expenses: ExpenseLine[];
  /** 0231-ээс өмнөх сан буцаахгүй. */
  unpriced?: UnpricedLine[];
  variableCost: number;
  fixedCost: number;
  profit: number;
  netProfit: number;
  potentialProfit: number;
  saleOrders: number;
  refundOrders: number;
  deliveries: {
    orders: number;
    returns: number;
    redeliveries: number;
    total: number;
  };
}

export const EXPENSE_CATEGORIES = [
  "ads",
  "software",
  "salary",
  "other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  ads: "Сурталчилгаа",
  software: "Software",
  salary: "Цалин (туслах ажилтан)",
  other: "Бусад",
};

export const EXPENSE_CATEGORY_HINT: Record<ExpenseCategory, string> = {
  ads: "Meta, инфлүэнсэр г.м. — сарын сүүлд",
  software: "Vercel, домэйн, AI — долларыг тогтмол ханшаар ₮ болгоно",
  salary: "Туслах ажилтны цалин (12% нь автоматаар)",
  other: "Дээрх ангилалд орохгүй тогтмол зардал",
};

/** V point-ийн шалтгаан (`loyalty_ledger.reason`). */
export const POINT_REASON_LABEL: Record<string, string> = {
  earn: "Захиалгын урамшуулал",
  redeem: "Захиалгад зарцуулсан",
  review: "Сэтгэгдэл",
  profile: "Мэдээлэл бөглөсөн",
  gift_card: "Бэлгийн карт",
  spin: "Азын хүрд",
  spin_cost: "Хүрд эргүүлэхэд зарцуулсан",
  cancel_reverse: "Цуцлалтын буцаалт",
  cancel_pending: "Цуцлалт (хүлээгдэж буй)",
  adjust: "Админы засвар",
};

export interface FinanceLine {
  label: string;
  /** Тэмдэгтэй дүн: хасагдах мөр сөрөг. */
  amount: number;
  /** Дэд дүн. */
  total?: boolean;
  /** Мэдээллийн мөр — нийлбэрт орохгүй (догол мөр). */
  note?: boolean;
}

/**
 * Борлуулалт → Цэвэр ашиг хүртэлх задаргаа (слайд 10–14). `total` мөр бүр
 * дээрх (note биш) мөрүүдийн нийлбэр — UI-ийн тест үүнийг шалгана.
 */
export function financeReportLines(r: FinanceReport): FinanceLine[] {
  const deliveryNet = r.deliveryCost - r.shippingPaid;
  return [
    { label: "Борлуулалт", amount: r.sales, total: true },
    { label: "QPay шимтгэл", amount: -r.qpayFee },
    {
      label: "Хүргэлтийн зардал (төлсөн хүргэлт хассан)",
      amount: -deliveryNet,
    },
    ...(r.refundFee
      ? [{ label: "Буцаалтаас суутгасан шимтгэл", amount: r.refundFee }]
      : []),
    { label: "Орлого", amount: r.revenue, total: true },
    { label: "Барааны зардал", amount: -r.goodsCost },
    { label: "Ашиг", amount: r.profit, total: true },
    { label: "Материалын зардал", amount: -r.materialCost },
    { label: "Маркетингийн зардал", amount: -r.marketing.total },
    { label: "Software", amount: -(r.software + r.sms) },
    { label: `Цалин`, amount: -r.salary.total },
    { label: "Сурталчилгаа", amount: -r.ads },
    ...(r.other ? [{ label: "Бусад зардал", amount: -r.other }] : []),
    { label: "Цэвэр ашиг", amount: r.netProfit, total: true },
    {
      label: "Маркетингийн зардал буцааж нэмэхэд",
      amount: r.marketing.total,
      note: true,
    },
    { label: "Боломжит ашиг", amount: r.potentialProfit, total: true },
  ];
}

/** Барааны ашгийн хүснэгтийн нэг хэмжээ (`admin_finance_products`). */
export interface ProductSizeRow {
  productId: string;
  brand: string;
  name: string;
  ml: number;
  qty: number;
  revenue: number;
  cost: number;
}

export interface ProductProfit {
  productId: string;
  brand: string;
  name: string;
  sizes: { ml: number; qty: number }[];
  ml: number;
  revenue: number;
  cost: number;
  profit: number;
  /** Ашиг / өртөг, % (слайд 12: «11.6%-ийн ашигтай»). null = өртөг 0. */
  markupPct: number | null;
  /** Ашиг / худалдааны дүн, % («үнийнхээ 10.4% нь ашиг»). */
  marginPct: number | null;
}

const pct = (a: number, b: number) =>
  b === 0 ? null : Math.round((a / b) * 1000) / 10;

/** Хэмжээ бүрийн мөрийг бараагаар нэгтгэж ашгаар эрэмбэлнэ. */
export function productProfits(rows: ProductSizeRow[]): ProductProfit[] {
  const by = new Map<string, ProductProfit>();
  for (const r of rows) {
    let p = by.get(r.productId);
    if (!p) {
      p = {
        productId: r.productId,
        brand: r.brand,
        name: r.name,
        sizes: [],
        ml: 0,
        revenue: 0,
        cost: 0,
        profit: 0,
        markupPct: null,
        marginPct: null,
      };
      by.set(r.productId, p);
    }
    if (r.qty !== 0) p.sizes.push({ ml: r.ml, qty: r.qty });
    p.ml += r.ml * r.qty;
    p.revenue += r.revenue;
    p.cost += r.cost;
  }
  const out = [...by.values()].filter((p) => p.revenue !== 0 || p.cost !== 0);
  for (const p of out) {
    p.sizes.sort((a, b) => a.ml - b.ml);
    p.profit = p.revenue - p.cost;
    p.markupPct = pct(p.profit, p.cost);
    p.marginPct = pct(p.profit, p.revenue);
  }
  return out.sort((a, b) => b.profit - a.profit);
}
