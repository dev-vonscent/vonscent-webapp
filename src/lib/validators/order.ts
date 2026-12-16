import { z } from "zod";
import { khorooRequired } from "@/lib/geo/locations";
import { GIFT_MAX_SAMPLES } from "@/lib/constants";

export const orderItemSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1),
  ml: z.number().int().positive(),
  qty: z.number().int().positive().max(99),
});

/** A bundle line from the cart — the server re-prices it authoritatively. */
export const collectionOrderSchema = z.object({
  collectionId: z.string().nullable().default(null),
  type: z.enum(["base", "custom"]),
  ml: z.number().int().positive(),
  qty: z.number().int().positive().max(99),
  memberVariantIds: z.array(z.string().min(1)).min(1),
});

/**
 * Нэмэлт барааны мөр (extras-shop-plan §10). Үнийг сервер сангаас авна;
 * `expectedUnitPrice` нь хэрэглэгчийн харсан үнэ — зөрвөл сервер чимээгүй
 * солихгүй, EXTRA_PRICE_CHANGED буцаана.
 */
export const extraOrderSchema = z.object({
  extraVariantId: z.string().uuid(),
  qty: z.number().int().positive().max(99),
  expectedUnitPrice: z.number().int().min(0).max(10_000_000),
});

/**
 * Хэрэглэгчийн баталсан дүнгүүд (§6.2 №5) — checkout-ийн тоймд харуулсан
 * яг тэр тоо. Сервер дахин бодсон дүн аль нэгээрээ зөрвөл захиалга
 * үүсэхгүй (COUPON_/LOYALTY_/SHIPPING_/TOTAL_CHANGED).
 */
export const expectedTotalsSchema = z.object({
  subtotal: z.number().int().min(0),
  discount: z.number().int().min(0),
  loyaltyUsed: z.number().int().min(0),
  shippingFee: z.number().int().min(0),
  total: z.number().int().min(0),
});

export const checkoutSchema = z.object({
  contactName: z.string().min(2, "Нэрээ оруулна уу"),
  contactPhone: z
    .string()
    .regex(/^\d{8}$/u, "8 оронтой утасны дугаар оруулна уу"),
  /**
   * Заавал биш. Бичсэн үед захиалгын дугаар ба төлбөрийн линк энэ хаяг руу
   * явна — зочин хэрэглэгчийн хувьд захиалгаа дахин олох цорын ганц шууд зам
   * (бүртгэлтэй хэрэглэгч `/account/orders`-оос олно).
   *
   * `union` нь хоосон мөрийг зөвшөөрөх ёстойгоос болсон: талбар нь хоосон
   * үлдэж болох тул `.email()` ганцаараа хоосон утгад унана. Серверт хоосон
   * мөрийг `null` болгож хадгална.
   */
  contactEmail: z
    .union([z.literal(""), z.string().email("Имэйл хаяг буруу байна")])
    .optional(),
  // Both are picked from the аймаг → сум/дүүрэг cascade, so both are required;
  // the values are Cyrillic names (the DB columns are plain text).
  shipCity: z.string().min(1, "Хот / аймгаа сонгоно уу"),
  shipDistrict: z.string().min(1, "Сум / дүүргээ сонгоно уу"),
  // Үүдэнд хүргэх хаягт заавал, унаагаар явах хаягт хоосон — бүсээс
  // хамаарах тул orders route шалгана (`detailMissing`).
  shipDetail: z.string().max(300).default(""),
  // Capital only, and folded into shipDetail for storage — kept as its own
  // field so the server can derive the delivery zone from it (todo.md B5b).
  // Хороотой хаягт заавал — доорх `checkoutOrderSchema`-г үз.
  shipKhoroo: z.number().int().positive().nullable().default(null),
  shipZone: z.string().min(1, "Хүргэлтийн хаягаа оруулна уу"),
  paymentMethod: z.enum(["qpay", "bank_transfer"]),
  /**
   * Хүргүүлэх өдөр — "yyyy-MM-dd" (UB). Хоосон бол сервер маргаашийг авна;
   * хэт эрт / хэт хол өдрийг ч сервер өөрөө зөв мужид нь оруулна
   * (place_order + orders route), тул энд зөвхөн хэлбэрийг шалгана.
   */
  deliverOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/u, "Огноо буруу байна")
    .optional(),
  note: z.string().max(500).optional(),
  couponCode: z.string().trim().max(40).optional(),
  loyaltyUsed: z.number().int().nonnegative().default(0),
  saveAddress: z.boolean().default(false),
  // Either loose items or bundles may be empty; the server rejects a truly
  // empty cart after pricing (EMPTY_CART).
  items: z.array(orderItemSchema).default([]),
  collections: z.array(collectionOrderSchema).default([]),
  /** Нэмэлт бараа (0149). Гурвын ядаж нэг нь хоосон биш — сервер EMPTY_CART. */
  extras: z.array(extraOrderSchema).max(50).default([]),
  /** Байхгүй бол (хуучин клиент) сервер дүнг тулгахгүй. */
  expected: expectedTotalsSchema.optional(),
  /**
   * Бэлгийн 1мл дээжийн сонголтууд. Сервер бүгдийг дахин шалгана: эрх нь
   * купоны дараах барааны дүнгийн 200,000₮ тутамд 1 (`GIFT_MAX_SAMPLES`
   * хүртэл), сонгосон ус нь админы бэлгийн санд байх ёстой.
   *
   * Нэг ус давтагдаж болно (`GIFT_PER_PRODUCT_LIMIT` хүртэл) тул энэ нь олонлог
   * биш жагсаалт. Дээд урт нь `GIFT_MAX_SAMPLES`-аас гарна: хуучин 8 гэсэн
   * тогтмол нь босготой уялдаагүй байсан бөгөөд эрх 9 болох дүнгийн үед бүхэл
   * захиалгыг Zod дээр унагаадаг байв.
   */
  giftProductIds: z.array(z.string().min(1)).max(GIFT_MAX_SAMPLES).default([]),
  /**
   * Хэрэглэсэн барааны нөхцөлийг зөвшөөрсөн (§18.5, 0155). Хоосон шил,
   * үлдэгдэлтэй шилтэй захиалгад заавал — шаардлагыг SQL ангилал+горимоос
   * шийднэ (`USED_GOODS_CONSENT_REQUIRED`).
   */
  usedGoodsConsent: z.boolean().default(false),
  /**
   * Бэлгийн боолтын сонголт (0226, туг `packaging_options`) — бараа биш.
   * `expectedPrice` нь хэрэглэгчийн харсан үнэ; зөрвөл SQL
   * `PACKAGING_PRICE_CHANGED`. `expected` (доор) нь боолтгүй барааны дүн.
   */
  packaging: z
    .object({
      optionId: z.string().uuid(),
      expectedPrice: z.number().int().min(0).max(10_000_000),
    })
    .strict()
    .nullable()
    .optional(),
  /**
   * Идемпотентын түлхүүр — нэг checkout оролдлогод нэг UUID. Хариу нь замдаа
   * алдагдаад хэрэглэгч дахин илгээхэд сервер шинэ захиалга үүсгэхгүй,
   * байгаагийнх нь дугаарыг буцаана (`order_requests`, 0087).
   *
   * `optional`: хуучин клиент болон гадны интеграци энэ түлхүүргүй ажиллана —
   * тэр үед зан төлөв нь өмнөхтэй яг адил.
   */
  requestId: z.string().uuid().optional(),
  /**
   * Азын хүрдний бодит шагнал (0165/0170) — энэ захиалгад 0₮-өөр хавсаргах
   * шагналын эргэлтүүд. Эзэмшил, хугацаа, нөөцийг `place_order_with_prizes`
   * шалгана; энд зөвхөн хэлбэр. `prizeSpinId` — нэг шагналтай хуучин клиент.
   */
  prizeSpinIds: z.array(z.string().uuid()).max(10).optional(),
  prizeSpinId: z.string().uuid().optional(),
});

/** Хорооны мессежийг нэг эх сурвалжаас — форм ба сервер ижил үг хэлнэ. */
export const KHOROO_REQUIRED_MESSAGE = "Хороогоо сонгоно уу";

/** Дэлгэрэнгүй хаягийн мессеж — форм ба сервер ижил үг хэлнэ. */
export const DETAIL_REQUIRED_MESSAGE = "Байр, орц, тоотоо оруулна уу";

/**
 * Захиалга хүлээж авах схем — `checkoutSchema` дээр хорооны нөхцөлт дүрэм.
 *
 * Тусдаа экспорт байгаа шалтгаан: `superRefine` нь `ZodEffects` буцаадаг бөгөөд
 * түүн дээр `.omit()` ажиллахгүй, харин checkout хуудас формынхоо схемийг
 * `checkoutSchema.omit({ items, collections })`-оор гаргадаг. Дээрээс нь тэр
 * форм хороог огт агуулдаггүй (RHF-ээс гадуур, popup дотор сонгогддог) тул
 * энэ дүрмийг формын resolver дээр тавибал УБ-ын захиалга бүр худал уначихна.
 * Хэрэглэгч рүү харсан шалгалт нь `AddressDialog` дотор, яг тэр select-ийн
 * хажууд; энэ нь серверийн хатуу хаалт (CLAUDE.md — client ба server хоёуланд).
 */
export const checkoutOrderSchema = checkoutSchema.superRefine((v, ctx) => {
  if (v.shipKhoroo == null && khorooRequired(v.shipCity, v.shipDistrict)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["shipKhoroo"],
      message: KHOROO_REQUIRED_MESSAGE,
    });
  }
});

/** Хадгалагдсан хэлбэрийн эхэнд нийлүүлсэн «12-р хороо, » угтвар. */
const KHOROO_PREFIX = /^\d+-р хороо(?:,\s*)?/u;

/**
 * Дэлгэрэнгүй хаяг (байр, орц, тоот) дутуу эсэх. Клиент хороог
 * `composeDetail`-аар мөрийн эхэнд нийлүүлдэг тул «12-р хороо» ганцаараа
 * хаяг болохгүй — угтварыг хасаж байж шалгана.
 *
 * Schema дээр биш: шаардах эсэх нь бүсээс (`isRemoteAddress`) хамаардаг бөгөөд
 * бүс нь админы тохиргоо — orders route түүнийг уншсаны дараа дуудна.
 */
export function detailMissing(shipDetail: string): boolean {
  return shipDetail.trim().replace(KHOROO_PREFIX, "").trim().length < 3;
}

/** Унаагаар явах хаягт гэрийн хаяг хадгалахгүй — зөвхөн хорооны угтвар. */
export function stripDetail(shipDetail: string): string {
  return KHOROO_PREFIX.exec(shipDetail.trim())?.[0].replace(/,\s*$/u, "") ?? "";
}

export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type OrderItemInput = z.infer<typeof orderItemSchema>;
export type CollectionOrderInput = z.infer<typeof collectionOrderSchema>;
export type ExtraOrderInput = z.infer<typeof extraOrderSchema>;
export type ExpectedTotals = z.infer<typeof expectedTotalsSchema>;
