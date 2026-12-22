import type { SaleRow } from "@/lib/orders/price-breakdown";
import type { QpayDeeplink } from "@/lib/payments/qpay-types";
import type { PaymentMethod } from "@/db/types";
import type { GiftSendStatus } from "@/features/gift-cards/send-status";

/**
 * Төлсний дараа бодитоор олгосон урамшуулал (`rewards.ts` → `orderRewards`).
 * Вэбийн «Танд нээгдсэн урамшуулал» ба имэйл хоёулаа энийг харуулна.
 */
export interface OrderRewards {
  /** Нээгдсэн V point (`loyalty_ledger`, `earn`, `released`). */
  points: number;
  /** Энэ захиалгын хүрдний эрх (`spin_wheel_credits`), туг хаалттай бол 0. */
  spins: number;
  /** Энэ захиалгаас үүссэн босготой купон (`coupons.source_order_id`). */
  coupon: {
    code: string;
    /** «10%» эсвэл «10,000₮». */
    label: string;
    endsAt: string | null;
  } | null;
}

export type { QpayDeeplink };

/** One line of the order being paid for, as stored on `order_items`. */
export interface PaymentLine {
  /** Барааны id — Purchase event-ийн `content_ids`. Бараа устсан бол null. */
  productId: string | null;
  name: string;
  brand: string;
  /** Декантын хэмжээ; нэмэлт барааны мөрөнд null (0146). */
  ml: number | null;
  /** Нэмэлт бараа бол хувилбарын нэр («Хар»); үнэртэнд null. */
  variantLabel: string | null;
  isExtra: boolean;
  qty: number;
  /** Төлсөн дүн — багцын гишүүнд хямдарсан. */
  lineTotal: number;
  /**
   * Үндсэн дүн (`lineBase`: хямдралтай дан мөрөнд base_price, бусад нь
   * list_price × qty). Тоймд ЭНЭ нь харагдана — нийлбэр «Нийт үндсэн үнэ».
   */
  baseTotal: number;
  /** 1мл бэлгийн дээж (0₮ мөр). */
  isSample: boolean;
  /** Бэлэг — сарын 1ml дээж эсвэл хүрдний шагнал (0₮). */
  isGift: boolean;
  /** Багцын нэр, багцын гишүүн мөр бол. */
  collectionName: string | null;
  image: string | null;
}

/**
 * Тоймын нэг мөр — «Миний захиалга»-тай ижил `buildOrderLines`-ийн дараалал
 * ба бүлэглэлт: дан (ml ↑) → нэмэлт → багц (ml ↑) → бэлэг.
 */
export type PaymentEntry =
  | { kind: "item"; key: string; line: PaymentLine }
  | {
      kind: "bundle";
      key: string;
      /** «NIGHT OUT багц», «Миний багц». */
      title: string;
      ml: number;
      qty: number;
      /** Гишүүдийн үндсэн үнийн нийлбэр. */
      baseTotal: number;
      /** Хүрдний шагнал болсон багц. */
      isGift: boolean;
      /** Багцын зураг, эс бөгөөс эхний гишүүнийх. */
      image: string | null;
      members: { brand: string; name: string }[];
    };

/** Everything `/pay/[token]` renders, resolved server-side from the token. */
export interface PaymentView {
  orderNo: string;
  total: number;
  /**
   * Төлж байгаа зүйлээ харуулах мөрүүд ба дүнгийн бүтэц. Хаяг, холбоо барих
   * мэдээлэл энд байхгүй хэвээр (линк дамжиж болно) — харин юуны төлөө
   * хэдэн төгрөг гэдгийг төлөгч хүн харах ёстой.
   */
  lines: PaymentLine[];
  /** Тоймд харагдах мөрүүд (бүлэглэсэн, эрэмбэлсэн). */
  entries: PaymentEntry[];
  /**
   * Захиалах мөчид ороогүй бэлгийн дээж (0149) — сангаас тул reload хийсэн ч
   * ижил. Нэр нь «Брэнд Нэр».
   */
  omittedGifts: { name: string; reason: "threshold" | "vial" | "stock" }[];
  subtotal: number;
  /** Багцын хямдралын өмнөх барааны дүн. Хуучин захиалгад null (0097). */
  grossSubtotal: number | null;
  /** Арга хэмжээ / хямдралын мөрүүд (0189). Хуучин захиалгад null. */
  saleBreakdown?: SaleRow[] | null;
  /** Хэрэглэсэн купоны код — тооцооны мөрийн шошгонд гарна. */
  couponCode: string | null;
  /** Хувийн купоны хувь (0199) — «Купон (10%)». */
  couponPct?: number | null;
  shippingFee: number;
  /** Бэлгийн боолт (0226) — тооцооны «+» мөр. */
  packagingFee?: number;
  packagingName?: string | null;
  discount: number;
  loyaltyUsed: number;
  /**
   * Төлсний дараа БОДИТООР олгосон урамшуулал (`orderRewards` — V point,
   * хүрдний эрх, купон). Захиалгын эзэн нэвтэрсэн, төлөгдсөн үед л; бусад
   * үед null (купоны код, оноо токен барьсан хэнд ч харагдахгүй).
   */
  rewards: OrderRewards | null;
  /**
   * Хүргэгдсэний дараа худалдаж авсан усандаа сэтгэгдэл бичвэл ус бүрт олгох
   * оноо (0117). Зочны захиалга болон урамшуулал унтарсан үед 0.
   */
  reviewPoints: number;
  paymentMethod: PaymentMethod;
  paid: boolean;
  /** Захиалга цуцлагдсан (нөөцийн хугацаа дууссан эсвэл гараар). */
  cancelled: boolean;
  /**
   * Цуцлагдсан захиалга «Дараа захиалах»-д хадгалагдсан хэвээр
   * (`saved_checkouts.source_order_id`). Хадгалсан мөрийг устгасан эсвэл
   * үргэлжлүүлж захиалсан бол худал — хадгалагдаагүйг «хадгалсан» гэж
   * харуулахгүй.
   */
  savedForLater: boolean;
  /**
   * Бүртгэлтэй хэрэглэгчийн, сагсны хуулбартай захиалга — «Дараа захиалах»
   * товч гарна. Бусад үед (зочин, хуучин захиалга) зөвхөн «Устгах» (0124).
   */
  canSaveForLater: boolean;
  /**
   * Нөөцийн хугацаа (`orders.reserve_expires_at`, ISO). Хэрэглэгчид түүнээс
   * `RESERVE_TIMEOUT_MINUTES − PAYMENT_WINDOW_MINUTES` минутын өмнөх цагийг
   * төлөх эцсийн хугацаа болгож тоолуураар харуулна. Хуучин захиалгад null.
   */
  expiresAt: string | null;
  /**
   * Төлсний дараах дэлгэцийн хувийн хэсэг (клиент, 2026-12-10) — захиалгын
   * ЭЗЭН нэвтэрсэн үед л. Төлбөрийн линк бусдад дамжиж болох тул нийт
   * худалдан авалт, хүрдний эрх зэргийг токен барьсан хэнд ч өгөхгүй.
   */
  owner: {
    /** «Миний захиалга» дахь энэ захиалгын хуудас — сэтгэгдэл тэнд бичигдэнэ. */
    orderId: string;
    /** Түвшний явц (туг `user_tiers`). `added` — энэ захиалгын нэмэгдэл. */
    tier: { before: number; added: number } | null;
  } | null;
  /** "yyyy-MM-dd" (UB) — chosen at checkout. */
  deliverOn: string | null;
  /**
   * Бэлгийн картын захиалга (0179) — хүргэлтгүй. Төлсний дараах дэлгэц,
   * хүргэх өдрийн мөр үүгээр солигдоно. Энгийн захиалгад null.
   */
  giftCard: {
    recipientName: string;
    recipientEmail: string | null;
    /** Товлосон илгээлт — ирээдүйн цаг бол «…-д илгээгдэнэ». */
    sendAt: string | null;
    /** Имэйл илгээгдсэн цаг — байвал «илгээлээ». */
    sentAt: string | null;
    /** «s***@gmail.com» — амжилтын хуудсанд. «Өөрөө өгнө» бол null. */
    recipientEmailMasked?: string | null;
    /** Хүлээн авагчийн имэйлийн төлөв (`gift-cards/send-status.ts`). */
    sendStatus?: GiftSendStatus;
  } | null;
  invoice: {
    invoiceId: string;
    /**
     * What the QR asks for. Equals `total` for a customer; smaller only for a
     * staff test order under QPAY_TEST_AMOUNT.
     */
    amount: number;
    qrText: string;
    qrImage: string | null;
    shortUrl: string | null;
    deeplinks: QpayDeeplink[];
  } | null;
  /** True when the invoice is locally simulated (no QPay credentials). */
  mock: boolean;
}
