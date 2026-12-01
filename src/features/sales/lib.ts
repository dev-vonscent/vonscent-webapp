/**
 * Нэртэй энгийн хямдрал (0188, туг `named_sales`, task 16.2–16.6) — цэвэр
 * функцууд. Сервер (`api.ts`) мөрүүдийг уншиж энд бүлэглэнэ; маягт (editor)
 * 16.3 / 16.5-ын дүрмийг ЭНД шалгана — SQL `save_sale` мөн адил дахин шалгана.
 */
import { ML_SIZES } from "@/lib/constants";
import { isoEndToDay, isoToDay } from "@/features/admin/lib/date-range";
import { salePhase, type SalePhase } from "@/features/products/sale";
import type { Gender } from "@/db/types";

/** «Нэргүй» бүлгийн id — URL `/admin/sales/unnamed`. */
export const UNNAMED_SALE_ID = "unnamed";
export const UNNAMED_SALE_NAME = "Нэргүй";

export type SalePcts = Partial<Record<string, number>>;

export interface SaleVariantRow {
  ml: number;
  price: number;
  salePrice: number | null;
  saleStartsAt: string | null;
  saleEndsAt: string | null;
  isActive: boolean;
  saleId: string | null;
}

export interface SaleProductRow {
  id: string;
  name: string;
  brand: string;
  gender: Gender;
  variants: SaleVariantRow[];
}

/** productId → тухайн барааны тусдаа хувь (0204) — ерөнхий хувийг бүхэлд нь орлоно. */
export type ProductPcts = Record<string, SalePcts>;

export interface SaleRecord {
  id: string;
  name: string;
  pcts: SalePcts;
  productPcts: ProductPcts;
  startsAt: string | null;
  endsAt: string;
}

/** Жагсаалтын нэг мөр — нэрт хямдрал эсвэл «Нэргүй» бүлэг. */
export interface SaleSummary {
  id: string;
  name: string;
  unnamed: boolean;
  phase: SalePhase;
  startsAt: string | null;
  endsAt: string | null;
  pcts: SalePcts;
  productCount: number;
  /** Тусдаа хувьтай барааны тоо (0204). */
  customCount: number;
}

/** Хямдралын өөрийн хугацаагаар төлөв (variant-ийн `salePhase`-тай ижил дүрэм). */
export function periodPhase(
  startsAt: string | null,
  endsAt: string | null,
  now: number,
): SalePhase {
  if (startsAt && Date.parse(startsAt) > now) return "scheduled";
  if (endsAt && Date.parse(endsAt) <= now) return "ended";
  return "active";
}

function variantPhase(v: SaleVariantRow, now: number): SalePhase | null {
  return salePhase(
    {
      price: v.price,
      sale_price: v.salePrice,
      sale_starts_at: v.saleStartsAt,
      sale_ends_at: v.saleEndsAt,
    },
    new Date(now),
  );
}

/**
 * Нэргүй (хуучин, 0166) хямдралын ДУУСААГҮЙ хэмжээ — `sale_id`-гүй
 * `sale_price`. Дууссан хямдралын `sale_price` санд үлддэг (хугацаа нь л
 * өнгөрнө) тул тэдгээрийг «Нэргүй» бүлэгт оруулбал засварлагч дууссан
 * барааг урьдчилан сонгож, «Хадгалах» нь тэдний хямдралыг сэргээнэ.
 */
export function isUnnamed(v: SaleVariantRow, now: number): boolean {
  return (
    v.saleId == null &&
    v.salePrice != null &&
    v.salePrice < v.price &&
    isOpen(v, now)
  );
}

/** Дуусаагүй (хүчинтэй эсвэл эхлээгүй) хямдралын хэмжээ. */
function isOpen(v: SaleVariantRow, now: number): boolean {
  const phase = variantPhase(v, now);
  return phase === "active" || phase === "scheduled";
}

const PHASE_ORDER: Record<SalePhase, number> = {
  active: 0,
  scheduled: 1,
  ended: 2,
};

/**
 * Жагсаалт (16.3): нэрт хямдралууд + хуучин нэргүй хэмжээнүүд байвал нэг
 * «Нэргүй» мөр (16.6). Эрэмбэ: хүчинтэй → эхлээгүй → дууссан, дотроо
 * дуусах хугацаагаар.
 */
export function summarizeSales(
  sales: SaleRecord[],
  products: SaleProductRow[],
  now: number,
): SaleSummary[] {
  const counts = new Map<string, Set<string>>();
  const unnamed: { product: string; v: SaleVariantRow }[] = [];
  for (const p of products) {
    for (const v of p.variants) {
      if (v.saleId) {
        const set = counts.get(v.saleId) ?? new Set<string>();
        set.add(p.id);
        counts.set(v.saleId, set);
      } else if (isUnnamed(v, now)) unnamed.push({ product: p.id, v });
    }
  }

  const rows: SaleSummary[] = sales.map((s) => {
    const members = counts.get(s.id);
    return {
      id: s.id,
      name: s.name,
      unnamed: false,
      phase: periodPhase(s.startsAt, s.endsAt, now),
      startsAt: s.startsAt,
      endsAt: s.endsAt,
      pcts: s.pcts,
      productCount: members?.size ?? 0,
      customCount: Object.keys(s.productPcts).filter((id) => members?.has(id))
        .length,
    };
  });

  if (unnamed.length > 0) {
    const phases = unnamed.map(({ v }) => variantPhase(v, now));
    const phase: SalePhase = phases.includes("active")
      ? "active"
      : phases.includes("scheduled")
        ? "scheduled"
        : "ended";
    const period = commonPeriod(unnamed.map(({ v }) => v));
    const pcts = derivePcts(unnamed.map(({ v }) => v));
    rows.push({
      id: UNNAMED_SALE_ID,
      name: UNNAMED_SALE_NAME,
      unnamed: true,
      phase,
      startsAt: period.startsAt,
      endsAt: period.endsAt,
      pcts,
      productCount: new Set(unnamed.map((u) => u.product)).size,
      customCount: Object.keys(unnamedProductPcts(products, pcts, now)).length,
    });
  }

  return rows.sort(
    (a, b) =>
      PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase] ||
      (Date.parse(b.endsAt ?? "") || Infinity) -
        (Date.parse(a.endsAt ?? "") || Infinity) ||
      a.name.localeCompare(b.name),
  );
}

/**
 * Хэмжээнүүдийн нийтлэг хугацаа — бүгд ижил бол тэр, эс бөгөөс хамгийн эрт
 * эхлэл / хамгийн хожуу төгсгөл (нэргүй бүлэгт ойролцоо харуулахад).
 */
export function commonPeriod(vs: SaleVariantRow[]): {
  startsAt: string | null;
  endsAt: string | null;
} {
  const starts = vs.map((v) => v.saleStartsAt);
  const ends = vs.map((v) => v.saleEndsAt);
  const startsAt = starts.some((s) => s == null)
    ? null
    : (starts as string[]).reduce<string | null>(
        (a, b) => (a == null || Date.parse(b) < Date.parse(a) ? b : a),
        null,
      );
  const endsAt = ends.some((e) => e == null)
    ? null
    : (ends as string[]).reduce<string | null>(
        (a, b) => (a == null || Date.parse(b) > Date.parse(a) ? b : a),
        null,
      );
  return { startsAt, endsAt };
}

/**
 * Хэмжээ бүрийн хувийг `sale_price`-аас буцааж олно (16.6 — «Нэргүй»-д
 * хадгалсан хувь байхгүй). 100₮-ийн тоймлолтоос болж яг таарахгүй тул
 * бүхэл хувь руу тоймлоод хэмжээ бүрт хамгийн олон давтагдсаныг авна.
 */
export function derivePcts(vs: SaleVariantRow[]): SalePcts {
  const byMl = new Map<number, Map<number, number>>();
  for (const v of vs) {
    if (v.salePrice == null || v.price <= 0 || v.salePrice >= v.price) continue;
    const pct = Math.round(100 - (v.salePrice * 100) / v.price);
    if (pct < 1) continue;
    const m = byMl.get(v.ml) ?? new Map<number, number>();
    m.set(pct, (m.get(pct) ?? 0) + 1);
    byMl.set(v.ml, m);
  }
  const out: SalePcts = {};
  for (const [ml, m] of byMl) {
    const [best] = [...m.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    out[String(ml)] = best[0];
  }
  return out;
}

/** Хоёр хувийн map ижил эсэх (хэмжээ бүрээр). */
export function samePcts(a: SalePcts, b: SalePcts): boolean {
  return ML_SIZES.every((ml) => a[String(ml)] === b[String(ml)]);
}

/**
 * «Нэргүй» (16.6): бараа бүрийн хувийг өөрийнх нь `sale_price`-аас сэргээж,
 * бүлгийн ерөнхий хувиас (`groupPcts`) ялгаатай барааг тусдаа хувьтай болгоно
 * — нэр өгч хадгалахад хуучин бараа бүрийн өөр өөр хувь алдагдахгүй.
 */
export function unnamedProductPcts(
  products: SaleProductRow[],
  groupPcts: SalePcts,
  now: number,
): ProductPcts {
  const out: ProductPcts = {};
  for (const p of products) {
    const rows = p.variants.filter((v) => isUnnamed(v, now));
    if (rows.length === 0) continue;
    const own = derivePcts(rows);
    if (!samePcts(own, groupPcts)) out[p.id] = own;
  }
  return out;
}

/** Барааны үйлчлэх хувь: тусдаа хувь байвал түүнийг, эс бөгөөс ерөнхийг. */
export function effectivePcts(
  productId: string,
  pcts: SalePcts,
  productPcts: ProductPcts,
): SalePcts {
  return productPcts[productId] ?? pcts;
}

/** Хямдралд орсон барааны id (`saleId === id`, эсвэл «Нэргүй»-д нэргүй мөр). */
export function memberIds(
  products: SaleProductRow[],
  saleId: string,
  now: number,
): string[] {
  return products
    .filter((p) =>
      p.variants.some((v) =>
        saleId === UNNAMED_SALE_ID ? isUnnamed(v, now) : v.saleId === saleId,
      ),
    )
    .map((p) => p.id);
}

/**
 * 16.3: өөр ДУУСААГҮЙ хямдралд байгаа бараа → тэр хямдралын нэр. Энэ
 * маягтын хямдрал (`currentId`) өөрөө тооцогдохгүй; «Нэргүй»-г засаж байх
 * үед нэргүй мөрүүд ч саад биш (нэрлэхэд шилжинэ).
 */
export function busyProducts(
  products: SaleProductRow[],
  sales: Pick<SaleRecord, "id" | "name">[],
  currentId: string | null,
  now: number,
): Map<string, string> {
  const names = new Map(sales.map((s) => [s.id, s.name]));
  const busy = new Map<string, string>();
  for (const p of products) {
    for (const v of p.variants) {
      if (!isOpen(v, now)) continue;
      if (v.saleId) {
        if (v.saleId === currentId) continue;
        busy.set(p.id, names.get(v.saleId) ?? UNNAMED_SALE_NAME);
      } else if (isUnnamed(v, now) && currentId !== UNNAMED_SALE_ID) {
        busy.set(p.id, UNNAMED_SALE_NAME);
      }
    }
  }
  return busy;
}

/** Хувь оруулсан хэмжээнүүд (1..max бүхэл тоо). */
export function validPcts(raw: Record<string, string>, max: number): SalePcts {
  const out: SalePcts = {};
  for (const ml of ML_SIZES) {
    const n = Number(raw[String(ml)]);
    if (raw[String(ml)]?.trim() && Number.isInteger(n) && n >= 1 && n <= max)
      out[String(ml)] = n;
  }
  return out;
}

/**
 * 16.5: сонгосон бараанаас аль нь (өөрийн үйлчлэх хувиар) хувь өгсөн хэмжээнүүдийн АЛЬ НЬ Ч дээр
 * хямдрахгүй (тэр хэмжээ зарагдахгүй / үнэгүй) — тэдгээрийг буцаана.
 * SQL `save_sale`-ийн `PRODUCT_WITHOUT_DISCOUNT`-ийн толь.
 */
export function productsWithoutDiscount(
  products: SaleProductRow[],
  selected: Iterable<string>,
  pcts: SalePcts,
  productPcts: ProductPcts = {},
): SaleProductRow[] {
  const ids = new Set(selected);
  return products.filter((p) => {
    if (!ids.has(p.id)) return false;
    const own = effectivePcts(p.id, pcts, productPcts);
    return !p.variants.some(
      (v) => v.isActive && v.price > 0 && own[String(v.ml)] != null,
    );
  });
}

/** «2026.11.13 – 11.21» / «2026.11.21 хүртэл» / «Хугацаагүй» (УБ өдрөөр). */
export function formatSalePeriod(
  startsAt: string | null,
  endsAt: string | null,
): string {
  const from = isoToDay(startsAt).replaceAll("-", ".");
  const to = isoEndToDay(endsAt).replaceAll("-", ".");
  if (!from && !to) return "Хугацаагүй";
  if (!from) return `${to} хүртэл`;
  if (!to) return `${from}-с хугацаагүй`;
  return from.slice(0, 4) === to.slice(0, 4)
    ? `${from} – ${to.slice(5)}`
    : `${from} – ${to}`;
}

/** «2ml 10% · 5ml 15%». */
export function formatPcts(pcts: SalePcts): string {
  const parts = ML_SIZES.filter((ml) => pcts[String(ml)] != null).map(
    (ml) => `${ml}ml ${pcts[String(ml)]}%`,
  );
  return parts.length ? parts.join(" · ") : "Хувьгүй";
}

/**
 * Барааны хугацаа давхцаж болох арга хэмжээ (0200): идэвхтэй, дуусаагүй.
 * `startsAt`/`endsAt` — ISO, төгсгөл exclusive.
 */
export interface EventSpan {
  name: string;
  startsAt: string;
  endsAt: string;
}

/**
 * Гар хямдралын хугацаатай давхцсан арга хэмжээнд орсон бараа → арга
 * хэмжээний нэр (клиентийн засвар 2026-11-21 сл.10, БАРААГААР). SQL
 * `sale_manual_event_conflicts`-тэй ижил дүрэм: хоосон эхлэл = -∞, хоосон
 * төгсгөл = +∞ (огноо сонгоогүй үед дуусаагүй бүх арга хэмжээ түгжинэ).
 */
export function eventBlocks(
  spans: Readonly<Record<string, readonly EventSpan[]>>,
  period: { startsAt: string | null; endsAt: string | null },
): Record<string, string> {
  const from = period.startsAt ? Date.parse(period.startsAt) : -Infinity;
  const to = period.endsAt ? Date.parse(period.endsAt) : Infinity;
  const out: Record<string, string> = {};
  for (const [productId, list] of Object.entries(spans)) {
    const hit = list.find(
      (e) => Date.parse(e.startsAt) < to && from < Date.parse(e.endsAt),
    );
    if (hit) out[productId] = hit.name;
  }
  return out;
}
