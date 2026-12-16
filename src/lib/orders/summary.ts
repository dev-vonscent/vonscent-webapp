import { formatPrice } from "@/lib/format";
import {
  MANUAL_SALE_LABEL,
  parseSaleBreakdown,
  saleTotalOf,
  type SaleRow,
} from "@/lib/orders/price-breakdown";

/**
 * Захиалгын тооцооны мөрүүд — нэг эх сурвалж.
 *
 * Pay хуудас, `/order/[token]`, `/account/orders/[id]`, админ дэлгэц,
 * нэхэмжлэх, и-мэйл — зургаан газар ижил блокийг тус тусад нь бичсэн байсан
 * тул checkout дээр хийсэн засвар (үндсэн үнэ ба багцын хямдралыг тусад нь
 * харуулах) тэдний алинд нь ч хүрээгүй. Одооноос мөр бүр эндээс гарна;
 * дэлгэц бүр зөвхөн ХЭРХЭН зурахаа мэднэ.
 *
 * Дараалал нь мөнгө хөдөлсний дараалал (task 10, клиентийн шийдвэр
 * 2026-11-17; засвар 2026-11-21 сл.8, 2026-12-09): Нийт үндсэн дүн → − Багцын
 * хямдрал → − Арга хэмжээ / Энгийн хямдрал → = Хямдралтай дүн → − Купон
 * (10%) → − V point → = Хөнгөлөлттэй дүн → + Хүргэлт. Купон нь хямдралын ДАРААХ
 * дүнгээс бодогддог (`validate_coupon`) тул арга хэмжээг купоноос өмнө
 * харуулна — эс бөгөөс мөрүүд тоогоор зөв уншигдахгүй. «Нийт төлөх» энд
 * БАЙХГҮЙ — тэр нь дэлгэц бүрт өөр жинтэй (том тоо, зураас) тул байрандаа
 * үлдэнэ.
 */
export interface OrderSummarySource {
  /** Багцын хямдралын ДАРААХ барааны дүн — `orders.subtotal`. */
  subtotal: number;
  /**
   * Хямдралын ӨМНӨХ барааны дүн (0097). 0097-оос өмнөх захиалгад null —
   * тэр үед багцын хямдралыг мэдэх аргагүй тул ганц «Барааны дүн» мөр гарна.
   */
  grossSubtotal: number | null;
  /**
   * Арга хэмжээ / гар хямдралын мөрүүд (0189 `orders.sale_breakdown`).
   * Хуучин захиалгад null — тэр үед хямдрал мөрийн үнэд шингэсэн хэвээр.
   */
  saleBreakdown?: SaleRow[] | null;
  /** Зөвхөн купоны хөнгөлөлт — `orders.discount`. */
  discount: number;
  couponCode?: string | null;
  /**
   * Хувийн купоны хувь (0199 `orders.coupon_pct`) — байвал «Купон (10%)»,
   * эс бөгөөс (мөнгөн купон, хуучин захиалга) «Купон · КОД».
   */
  couponPct?: number | null;
  loyaltyUsed: number;
  shippingFee: number;
  /**
   * Бэлгийн боолтын үнэ (0226 `orders.packaging_fee`) — хөнгөлөлтөд
   * хамаарахгүй, хүргэлтийн өмнө «+». 0 / байхгүй бол мөр гарахгүй.
   */
  packagingFee?: number;
  /** Сонгосон боолтын нэр (`order_packaging.name` snapshot). */
  packagingName?: string | null;
}

export interface OrderSummaryRow {
  label: string;
  value: string;
  /** Хасагдаж буй мөр — дэлгэц үүнийг өөр өнгөөр тэмдэглэж болно. */
  credit?: boolean;
  /** Хямдралын дараах дэд дүн — бусад мөрөөс бага зэрэг тод. */
  strong?: boolean;
}

/** Багцаас хэмнэсэн дүн. Мэдэгдэхгүй (хуучин захиалга) бол 0. */
export function bundleSavingsOf(o: OrderSummarySource): number {
  if (o.grossSubtotal == null) return 0;
  return Math.max(o.grossSubtotal - o.subtotal, 0);
}

export function orderSummaryRows(
  o: OrderSummarySource,
  opts: { shipping?: boolean } = {},
): OrderSummaryRow[] {
  const bundle = bundleSavingsOf(o);
  const sales = o.saleBreakdown ?? [];
  const sale = saleTotalOf(sales);
  const rows: OrderSummaryRow[] = [];

  if (bundle > 0 || sale > 0) {
    // Үндсэн үнийн нийлбэр = багцын өмнөх дүн (`gross_subtotal`, хямдарсан
    // мөрийн үнээр) + хямдрал.
    rows.push({
      label: "Нийт үндсэн дүн",
      value: formatPrice((o.grossSubtotal ?? o.subtotal) + sale),
    });
  } else {
    rows.push({ label: "Барааны дүн", value: formatPrice(o.subtotal) });
  }

  if (bundle > 0) {
    rows.push({
      label: "Багцын хямдрал",
      value: `−${formatPrice(bundle)}`,
      credit: true,
    });
  }

  for (const r of sales) {
    rows.push({
      label: saleRowLabel(r.label),
      value: `−${formatPrice(r.amount)}`,
      credit: true,
    });
  }

  // Хямдралын (багц, арга хэмжээ, гар хямдрал) дараах барааны дүн — купон
  // энэ дүнгээс бодогдоно (`validate_coupon`) тул купоноос ӨМНӨ (клиентийн
  // засвар 2026-11-21 сл.8, хуучин нэр нь «Хямдарсан үнэ», купоны дараа;
  // 2026-12-09-нд «Нийт барааны үнэ» → «Хямдралтай дүн»).
  if (bundle > 0 || sale > 0) {
    rows.push({
      label: "Хямдралтай дүн",
      value: formatPrice(o.subtotal),
      strong: true,
    });
  }

  if (o.discount > 0) {
    rows.push({
      label: couponLabel(o),
      value: `−${formatPrice(o.discount)}`,
      credit: true,
    });
  }

  if (o.loyaltyUsed > 0) {
    rows.push({
      label: "V point",
      value: `−${formatPrice(o.loyaltyUsed)}`,
      credit: true,
    });
  }

  // Купон, V point-ын дараах дүн — хүргэлтээс ӨМНӨ (клиентийн засвар
  // 2026-12-09). Аль нь ч байхгүй бол дээрх дүнтэй ижил тоо давтагдах тул
  // нууна.
  if (o.discount > 0 || o.loyaltyUsed > 0) {
    rows.push({
      label: "Хөнгөлөлттэй дүн",
      value: formatPrice(Math.max(o.subtotal - o.discount - o.loyaltyUsed, 0)),
      strong: true,
    });
  }

  if ((o.packagingFee ?? 0) > 0) {
    rows.push({
      // Боолтын нэр өөрөө хангалттай («Бэлгийн боолт · Бэлгийн боолт»
      // гэж давхардаж байв). Нэргүй хуучин мөрөнд л ерөнхий нэр.
      label: o.packagingName?.trim() || "Бэлгийн боолт",
      value: `+${formatPrice(o.packagingFee!)}`,
    });
  }

  if (opts.shipping !== false) {
    rows.push({
      label: "Хүргэлт",
      value: o.shippingFee === 0 ? "Үнэгүй" : `+${formatPrice(o.shippingFee)}`,
    });
  }

  return rows;
}

/**
 * Гар хямдралын мөр — арга хэмжээнд ороогүй барааны хямдрал. Сан
 * (`order_items.sale_label`, `orders.sale_breakdown`, 0189) «Хямдрал» гэж
 * хадгалдаг тул нэрийг зөвхөн харуулахдаа солино: хуучин захиалга ч,
 * checkout-ын урьдчилсан тооцоо ч ижил нэртэй гарна.
 */
const MANUAL_SALE_DISPLAY = "Энгийн хямдрал";

function saleRowLabel(label: string): string {
  return label === MANUAL_SALE_LABEL ? MANUAL_SALE_DISPLAY : label;
}

/**
 * «Купон (10%)» → «Купон · КОД» → «Хөнгөлөлт». Хувь нь зөвхөн хөнгөлөлт
 * «Хямдралтай дүн»-гийн яг тэр хувь байх үед — дээд хязгаартай
 * (`max_discount`) купон таслагдсан бол «10%» нь тоотой таарахгүй тул кодоор.
 */
function couponLabel(o: OrderSummarySource): string {
  const pct = o.couponPct;
  if (
    pct != null &&
    pct > 0 &&
    o.discount >= Math.floor((o.subtotal * pct) / 100)
  ) {
    return `Купон (${pct}%)`;
  }
  return o.couponCode ? `Купон · ${o.couponCode}` : "Хөнгөлөлт";
}

/**
 * `orders` мөрийг (snake_case) тоймын эх өгөгдөл болгон хөрвүүлэх.
 *
 * Админ, бүртгэл, нэхэмжлэх, и-мэйл дөрөв нь DB мөрийг шууд уншдаг тул энэ
 * гүүр байхгүй бол тус бүрдээ ижил дөрвөн мөр бичих болно.
 */
export function summarySource(o: {
  subtotal: number;
  gross_subtotal: number | null;
  /** 0189 — хуучин захиалга, эсвэл баганыг уншаагүй query-д байхгүй. */
  sale_breakdown?: unknown;
  discount: number;
  coupon_code?: string | null;
  /** 0199 — query уншаагүй / хуучин бол байхгүй. */
  coupon_pct?: number | null;
  loyalty_used: number;
  shipping_fee: number;
  /** 0226 — query уншаагүй / хуучин бол байхгүй. */
  packaging_fee?: number | null;
  packaging_name?: string | null;
}): OrderSummarySource {
  return {
    subtotal: o.subtotal,
    grossSubtotal: o.gross_subtotal,
    saleBreakdown: parseSaleBreakdown(o.sale_breakdown),
    discount: o.discount,
    couponCode: o.coupon_code ?? null,
    couponPct: o.coupon_pct ?? null,
    loyaltyUsed: o.loyalty_used,
    shippingFee: o.shipping_fee,
    packagingFee: o.packaging_fee ?? 0,
    packagingName: o.packaging_name ?? null,
  };
}
