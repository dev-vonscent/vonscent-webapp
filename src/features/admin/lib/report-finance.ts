/**
 * Тайлангийн мөнгөний тоо (0111_report_finance) ба түүний задаргаа.
 *
 * Бүх тоог SQL бодно — энд зөвхөн мөр, шошго, тэмдгийг нэг газар тогтооно,
 * ингэснээр дэлгэц, хэвлэх хуудас хоёр нэг задаргаа харуулна.
 *
 *   Барааны нийт дүн + Бэлгийн карт − Купон − V-point − Буцаалт = Цэвэр борлуулалт
 *
 * Бэлгийн карт (0180, gift-cards-plan §7) зарагдсан сардаа бүтэн дүнгээр
 * орлого; хожим оноогоор авсан бараа «V-point» мөрөөр хасагдана — нийлбэр нь
 * дансанд орсон мөнгөтэй таарна, давхар тоологдохгүй. SQL-ийн `goods` картыг
 * агуулдаг; энд л мөр болгон салгана.
 *   Цэвэр борлуулалт − QPay шимтгэл + Буцаалтын шимтгэл − Бараа = Ашиг
 *
 * Хүргэлт нь дамжин өнгөрөх мөнгө (клиент хүргэлтийн компанид тэр чигээр
 * нь төлдөг) — аль ч тоонд орохгүй, зөвхөн мэдээлэл болж харагдана.
 */

export interface ReportFinance {
  /** Барааны дүн, купоноос өмнө (sale/багцын үнэ орсон). */
  goods: number;
  coupon: number;
  points: number;
  /** Мужид БУЦААГДСАН захиалгын цэвэр барааны дүн. */
  refunds: number;
  /** goods − coupon − points − refunds. Хөгжүүлэгчийн хөлсний суурь. */
  netSales: number;
  /** Хэрэглэгчийн төлсөн хүргэлт — дамжин өнгөрнө. */
  shipping: number;
  qpayFee: number;
  /** Буцаалтаас суутгаж, дэлгүүрт үлдсэн шимтгэл. */
  refundFee: number;
  /**
   * Бүх худалдан авалт авсан өдрөөр (0156): үнэртний эх сав + restock,
   * нэмэлт бараа, сав (1/2ml-ийг оруулаад).
   */
  purchases: number;
  profit: number;
  saleOrders: number;
  refundOrders: number;
  /** Цуцлагдсан боловч мөнгө нь хараахан буцаагдаагүй. */
  pendingRefundOrders: number;
  pendingRefundAmount: number;
  /** `goods`-ийн нэмэлт барааны хэсэг (0146) — үлдсэн нь үнэртэн. */
  extrasGoods: number;
  /** `purchases`-ийн задаргаа (0156). */
  perfumePurchases: number;
  extrasPurchases: number;
  vialPurchases: number;
  /** `goods`-ийн бэлгийн картын хэсэг (0180). */
  giftCardGoods: number;
  giftCardSold: number;
  /** Мэдээлэл: мужид оноо болсон / хугацаа дууссан, одоогийн үлдэгдэл. */
  giftCardRedeemed: number;
  giftCardExpired: number;
  giftCardOutstanding: number;
}

export const EMPTY_FINANCE: ReportFinance = {
  goods: 0,
  coupon: 0,
  points: 0,
  refunds: 0,
  netSales: 0,
  shipping: 0,
  qpayFee: 0,
  refundFee: 0,
  purchases: 0,
  profit: 0,
  saleOrders: 0,
  refundOrders: 0,
  pendingRefundOrders: 0,
  pendingRefundAmount: 0,
  extrasGoods: 0,
  perfumePurchases: 0,
  extrasPurchases: 0,
  vialPurchases: 0,
  giftCardGoods: 0,
  giftCardSold: 0,
  giftCardRedeemed: 0,
  giftCardExpired: 0,
  giftCardOutstanding: 0,
};

/** `admin_report_finance`-ийн мөр. PostgREST bigint-ийг number-оор өгнө. */
export interface FinanceRow {
  goods: number;
  coupon: number;
  points: number;
  refunds: number;
  net_sales: number;
  shipping: number;
  qpay_fee: number;
  refund_fee: number;
  purchases: number;
  profit: number;
  sale_orders: number;
  refund_orders: number;
  pending_refund_orders: number;
  pending_refund_amount: number;
  /** 0146-аас өмнөх сан дээр байхгүй. */
  extras_goods?: number | null;
  /** 0156-аас өмнөх сан дээр байхгүй — тэр үед бүх худалдан авалт үнэртнийх. */
  perfume_purchases?: number | null;
  extras_purchases?: number | null;
  vial_purchases?: number | null;
  /** 0180-аас өмнөх сан дээр байхгүй. */
  gift_card_goods?: number | null;
  gift_card_sold?: number | null;
  gift_card_redeemed?: number | null;
  gift_card_expired?: number | null;
  gift_card_outstanding?: number | null;
}

export function financeFromRow(r: FinanceRow): ReportFinance {
  return {
    goods: Number(r.goods),
    coupon: Number(r.coupon),
    points: Number(r.points),
    refunds: Number(r.refunds),
    netSales: Number(r.net_sales),
    shipping: Number(r.shipping),
    qpayFee: Number(r.qpay_fee),
    refundFee: Number(r.refund_fee),
    purchases: Number(r.purchases),
    profit: Number(r.profit),
    saleOrders: Number(r.sale_orders),
    refundOrders: Number(r.refund_orders),
    pendingRefundOrders: Number(r.pending_refund_orders),
    pendingRefundAmount: Number(r.pending_refund_amount),
    extrasGoods: Number(r.extras_goods ?? 0),
    perfumePurchases: Number(r.perfume_purchases ?? r.purchases),
    extrasPurchases: Number(r.extras_purchases ?? 0),
    vialPurchases: Number(r.vial_purchases ?? 0),
    giftCardGoods: Number(r.gift_card_goods ?? 0),
    giftCardSold: Number(r.gift_card_sold ?? 0),
    giftCardRedeemed: Number(r.gift_card_redeemed ?? 0),
    giftCardExpired: Number(r.gift_card_expired ?? 0),
    giftCardOutstanding: Number(r.gift_card_outstanding ?? 0),
  };
}

export interface FinanceLine {
  label: string;
  /** Тэмдэгтэй дүн: хасагдах мөр сөрөг. */
  amount: number;
  /** Дэд дүн (Цэвэр борлуулалт, Ашиг). */
  total?: boolean;
  /**
   * Мөрийн задаргаа (мэдээлэл) — нийлбэрт дахин орохгүй. Одоогоор зөвхөн
   * худалдан авалт: үнэртэн / нэмэлт бараа / сав.
   */
  parts?: { label: string; amount: number }[];
}

/** Ашгийн задаргаа — дээрээс доош нэмэхэд `total` мөр бүр гарна. */
export function financeLines(f: ReportFinance): FinanceLine[] {
  // Карт зарагдаагүй мужид мөр нэмэгдэхгүй — хуучин задаргаа яг хэвээр.
  const goodsLines: FinanceLine[] =
    f.giftCardGoods > 0
      ? [
          { label: "Барааны нийт дүн", amount: f.goods - f.giftCardGoods },
          { label: "Бэлгийн карт", amount: f.giftCardGoods },
        ]
      : [{ label: "Барааны нийт дүн", amount: f.goods }];
  return [
    ...goodsLines,
    { label: "Купон", amount: -f.coupon },
    { label: "V-point", amount: -f.points },
    { label: "Буцаалт", amount: -f.refunds },
    { label: "Цэвэр борлуулалт", amount: f.netSales, total: true },
    { label: "QPay шимтгэл", amount: -f.qpayFee },
    { label: "Буцаалтаас суутгасан шимтгэл", amount: f.refundFee },
    {
      label: "Бараа худалдан авалт",
      amount: -f.purchases,
      // Нэмэлт бараа, сав авсан мужид л задаргаа — эс бөгөөс бүгд үнэртэн.
      ...(f.extrasPurchases + f.vialPurchases > 0 && {
        parts: [
          { label: "Үнэртэн (эх сав, нөхөлт)", amount: -f.perfumePurchases },
          { label: "Нэмэлт бараа", amount: -f.extrasPurchases },
          { label: "Сав", amount: -f.vialPurchases },
        ].filter((p) => p.amount !== 0),
      }),
    },
    { label: "Ашиг", amount: f.profit, total: true },
  ];
}

/** «Нэмэлт бараа» хэсэг — ангилал бүрээр (0156 `admin_report_extras`). */
export interface ReportExtraCategory {
  slug: string;
  name: string;
  /** Мужид төлсөн захиалгын мөрийн дүн, купоноос өмнө. */
  sales: number;
  soldQty: number;
  /** Авсан өдрөөр. */
  purchases: number;
  purchasedQty: number;
}

/** Сав — өнгө × хэмжээ (0156 `admin_report_vials`). */
export interface ReportVial {
  id: string;
  style: "black" | "pink" | "silver" | null;
  ml: number;
  purchasedQty: number;
  purchases: number;
  /** Мужид хүргэгдсэн: үнэртний декант, бэлгийн дээж, дангаар зарсан. */
  usedPerfume: number;
  usedGift: number;
  soldStandalone: number;
  /** Одоогийнх; null = тоолж эхлээгүй. */
  onHand: number | null;
  reserved: number;
  /** Чөлөөт тоо энэ хэмжээнд хүрвэл «Бага». */
  lowThreshold: number;
  isActive: boolean;
}

export type VialStockState = "uncounted" | "out" | "low" | "ok";

/** Захиалгад түгжигдээгүй, зарж болох ширхэг. Тоолоогүй бол null. */
export function vialAvailable(v: Pick<ReportVial, "onHand" | "reserved">) {
  return v.onHand == null ? null : Math.max(v.onHand - v.reserved, 0);
}

export function vialStockState(
  v: Pick<ReportVial, "onHand" | "reserved" | "lowThreshold">,
): VialStockState {
  const available = vialAvailable(v);
  if (available == null) return "uncounted";
  if (available <= 0) return "out";
  if (available <= v.lowThreshold) return "low";
  return "ok";
}

/** Мужид хүргэгдсэн нийт хэрэглээ (үнэртэнтэй + бэлгийн дээж + дангаар). */
export function vialUsed(
  v: Pick<ReportVial, "usedPerfume" | "usedGift" | "soldStandalone">,
): number {
  return v.usedPerfume + v.usedGift + v.soldStandalone;
}

/**
 * Одоогийн чөлөөт нөөц мужийн дундаж хэрэглээгээр хэдэн хоног хүрэх вэ.
 * Хэрэглээгүй, эсвэл мужийн урт мэдэгдэхгүй (Бүх хугацаа) бол null.
 */
export function daysOfCover(
  available: number | null,
  used: number,
  rangeDays: number | null,
): number | null {
  if (available == null || !rangeDays || rangeDays <= 0 || used <= 0) {
    return null;
  }
  return Math.floor(available / (used / rangeDays));
}
