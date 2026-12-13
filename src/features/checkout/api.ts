import "server-only";
import { getProductById, fetchProducts } from "@/features/products/api";
import { maxUnits } from "@/features/products/sellable";
import { BUNDLE_ML_SIZES, SHIPPING_ZONES } from "@/lib/constants";
import { getShippingSettings } from "@/features/content/api";
import {
  getCollectionSettings,
  getCollectionOrderInfo,
} from "@/features/collections/api";
import {
  bundleEventSaving,
  bundlePrice,
  discountForMl,
  memberUnitPrice,
  spreadBundleTotal,
  withEventPcts,
} from "@/features/collections/pricing";
import { resolveZone, zoneKey } from "@/lib/geo/zone";
import type {
  CheckoutInput,
  OrderItemInput,
  CollectionOrderInput,
} from "@/lib/validators/order";

export interface PricedLine {
  productId: string;
  variantId: string;
  name: string;
  brand: string;
  ml: number;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  /** Set on bundle lines so the order route persists the grouping. */
  collectionId?: string | null;
  collectionName?: string;
  isGift?: boolean;
}

/**
 * Үнэлэгдсэн багц бүрийн арга хэмжээний хэсэг (16.7) — задаргааны
 * «<Event нэр>» мөр. Event-гүй бол null. `priceCollectionLines`-ийн
 * `bundleEvents`-ийн дараалал нь үнэлэгдсэн багцуудын дараалал.
 */
export interface BundleEventPart {
  label: string;
  /** 1 ширхэгт ногдох хэмнэлт (багцынх бүхэлдээ, 0201), ₮. */
  saving: number;
}

export interface OrderSummary {
  lines: PricedLine[];
  subtotal: number;
  /** The zone actually charged — derived from the address where a rule covers it. */
  shipZone: string;
  shippingFee: number;
  discount: number;
  total: number;
}

/**
 * Recompute every line's price from authoritative product data — never trust
 * prices sent by the client (development.md §7.5).
 *
 * A line whose product or size is gone (deleted, deactivated) is reported in
 * `missing` rather than dropped in silence: the browser's cart is persisted in
 * localStorage and can easily outlive the catalogue, and quietly charging for
 * whatever survived would ship an order nobody placed.
 */
export async function priceLines(items: OrderItemInput[]): Promise<{
  lines: PricedLine[];
  missing: OrderItemInput[];
  stock: StockMap;
}> {
  const lines: PricedLine[] = [];
  const missing: OrderItemInput[] = [];
  const stock: StockMap = new Map();
  for (const item of items) {
    const product = await getProductById(item.productId);
    if (!product) {
      missing.push(item);
      continue;
    }
    // Эх савны үлдэгдлийг мөрийн хажуугаар авч явна: `sellable` нь НЭГ
    // ширхэгийн асуулт тул нийт ml-ийг `findStockShortages` тусад нь шалгана.
    stock.set(product.id, product.soldOut ? 0 : product.availableMl);
    const variant = product.variants.find((v) => v.id === item.variantId);
    // `sellable` нь идэвхтэй эсэх + эх савны үлдэгдэл + ХООСОН САВНЫ ТҮГЖЭЭ
    // (0095) гурвыг агуулна. Үлдэгдлийг `place_order` нөөц түгжихдээ дахин
    // шалгах ч савны түгжээг эндээс цааш нэвтрүүлэх нь утгагүй: тэр хэмжээг
    // цутгах сав алга.
    if (!variant || !variant.sellable) {
      missing.push(item);
      continue;
    }
    const unitPrice = variant.price;
    lines.push({
      productId: item.productId,
      variantId: item.variantId,
      name: product.name,
      brand: product.brand,
      ml: variant.ml,
      qty: item.qty,
      unitPrice,
      lineTotal: unitPrice * item.qty,
    });
  }
  return { lines, missing, stock };
}

/**
 * Re-price every bundle from authoritative product data. A base bundle's
 * discount comes from its `collections` row; a custom one uses the shop-wide
 * custom rate. The discount is spread across member lines (each keeps a
 * discounted unit_price). Never trust prices sent by the client.
 *
 * Багц бэлэг авчирдаггүй, тусдаа бэлгийн эрх ч өгдөггүй: бэлгийн эрх зөвхөн
 * захиалгын нийт дүнгээс бодогдоно (src/lib/gift.ts).
 */
export async function priceCollectionLines(
  cols: CollectionOrderInput[],
): Promise<{
  lines: PricedLine[];
  pricedBundles: number;
  /** Үнэлэгдсэн багц бүрийн event хэсэг (16.7), null = event-гүй. */
  bundleEvents: (BundleEventPart | null)[];
  stock: StockMap;
}> {
  if (!cols.length)
    return { lines: [], pricedBundles: 0, bundleEvents: [], stock: new Map() };
  const [products, settings] = await Promise.all([
    fetchProducts(),
    getCollectionSettings(),
  ]);
  const variantIndex = new Map<
    string,
    {
      product: (typeof products)[number];
      price: number;
      /** Үндсэн үнэ — бэлэн багц үүгээр (plan §5.3). */
      basePrice: number;
      ml: number;
      active: boolean;
    }
  >();
  const stock: StockMap = new Map();
  for (const p of products) {
    stock.set(p.id, p.soldOut ? 0 : p.availableMl);
    for (const v of p.variants) {
      variantIndex.set(v.id, {
        product: p,
        price: v.price,
        basePrice: v.basePrice,
        ml: v.ml,
        // Багцын гишүүн ч мөн адил: савгүй хэмжээ бүхий багц захиалагдахгүй.
        active: v.sellable,
      });
    }
  }

  const out: PricedLine[] = [];
  const bundleEvents: (BundleEventPart | null)[] = [];
  let pricedBundles = 0;
  for (const col of cols) {
    // A bundle prices over the sizes the shop sells.
    if (!(BUNDLE_ML_SIZES as readonly number[]).includes(col.ml)) continue;
    // Duplicated member variants would double-charge one product's discount
    // weighting — a tampered payload, not something the builder produces.
    if (new Set(col.memberVariantIds).size !== col.memberVariantIds.length)
      continue;

    const members = col.memberVariantIds
      .map((id) => {
        const e = variantIndex.get(id);
        return e ? { ...e, variantId: id } : null;
      })
      .filter((m): m is NonNullable<typeof m> => Boolean(m));
    // Reject a tampered bundle (missing / inactive / wrong-size member).
    if (members.length !== col.memberVariantIds.length) continue;
    if (members.some((m) => !m.active || m.ml !== col.ml)) continue;

    let discountPct = settings.customDiscountPct;
    /** Event-гүй үеийн хувь — event үйлчилж буй эсэхийг шалгана. */
    let basePct = discountPct;
    let eventName: string | null = null;
    let name = "Миний багц";
    if (col.type === "base" && col.collectionId) {
      const info = await getCollectionOrderInfo(col.collectionId);
      if (!info) continue; // base bundle vanished — drop it
      // Админ энэ хэмжээг гараар хаасан (0220) — үлдэгдэлтэй ч зарахгүй.
      if (info.disabledMls.includes(col.ml)) continue;
      // The order's member set must BE the collection's roster — otherwise a
      // client could put any product under the collection's discount.
      const roster = new Set(info.memberProductIds);
      const ordered = new Set(members.map((m) => m.product.id));
      if (
        roster.size === 0 ||
        ordered.size !== roster.size ||
        [...ordered].some((id) => !roster.has(id))
      )
        continue;
      // Priced at the size actually ordered: a bundle may discount 20ml harder
      // than 2ml (0051), so taking the bundle default here would charge the
      // wrong total for every overridden size.
      basePct = discountForMl(col.ml, info.discountPct, info.mlDiscounts);
      // 16.7: LIVE арга хэмжээний хувь суурийг ОРЛОНО, greatest хамгаалалттай.
      // Туг хаалттай бол `info.event` null → `discountPct === basePct`.
      discountPct = info.event
        ? discountForMl(
            col.ml,
            info.discountPct,
            withEventPcts(info.discountPct, info.mlDiscounts, info.event.pcts),
          )
        : basePct;
      eventName = info.event?.name ?? null;
      name = info.name;
    } else {
      // Custom bundles obey the shop-wide builder rules even when the payload
      // bypasses the UI.
      if (!settings.customEnabled) continue;
      if (members.length < settings.minItems) continue;
      if (settings.maxItems != null && members.length > settings.maxItems)
        continue;
    }

    // Бэлэн ба угсарсан багц хоёулаа гишүүний ҮНДСЭН үнээс — барааны
    // хямдрал (гар, арга хэмжээ) нөлөөлөхгүй (plan §5.3, task 8.2; B5
    // «давхарлах» шийдвэр цуцлагдсан). Харагдах үнэ (`memberPrices`) ба
    // захиалгын `unit_price` нэг дүрмээр — эс бөгөөс зөрнө.
    const unitOf = (m: (typeof members)[number]) => memberUnitPrice(m);
    const memberSum = members.reduce((s, m) => s + unitOf(m), 0);
    // «Тогтмол үнэ» (0054) тооцоонд орохгүй (task 17) — багц үргэлж
    // гишүүдийн нийлбэрээс хувиар.
    const total = bundlePrice(memberSum, discountPct, settings.roundTo);

    // Spread the discounted total across members; the last line absorbs the
    // rounding remainder so the parts sum exactly to `total`.
    const units = spreadBundleTotal(members.map(unitOf), total);
    members.forEach((m, i) => {
      const unit = units[i];
      out.push({
        productId: m.product.id,
        variantId: m.variantId,
        name: m.product.name,
        brand: m.product.brand,
        ml: col.ml,
        qty: col.qty,
        unitPrice: unit,
        lineTotal: unit * col.qty,
        collectionId: col.collectionId,
        collectionName: name,
        isGift: false,
      });
    });

    const saving = eventName
      ? bundleEventSaving(memberSum, basePct, total, settings.roundTo)
      : 0;
    bundleEvents.push(
      eventName && saving > 0 ? { label: eventName, saving } : null,
    );
    pricedBundles += 1;
  }
  return { lines: out, pricedBundles, bundleEvents, stock };
}

/** Багцын нэг хэмжээний үнэ — захиалгын үеийн тооцоотой яг ижил. */
export interface BundleSizeQuote {
  ml: number;
  /** Гишүүн бүр энэ хэмжээгээр зарагдаж, багц үнэлэгдсэн эсэх. */
  available: boolean;
  /** Багцын эцсийн (хямдарсан) үнэ, 1 ширхэг. */
  price: number;
  /** Гишүүдийн үнийн нийлбэр (хямдралын өмнөх). */
  memberSum: number;
  discountPct: number;
  /** Арга хэмжээний нэр (16.7), event-гүй бол null. */
  saleLabel: string | null;
  /** Event-ийн хэмнэлт, 1 ширхэг (₮) — багцынх бүхэлдээ (0201). */
  saleAmount: number;
  /** Тухайн хэмжээний гишүүн variant-ууд, багцын гишүүдийн дарааллаар. */
  members: { productId: string; variantId: string; price: number }[];
}

/**
 * Сагсан дахь багцыг ӨӨР хэмжээ рүү шилжүүлэхэд хэрэгтэй үнийн хүснэгт
 * (төлбөрийн хуудасны «Засах» dialog).
 *
 * Үнийг клиент дээр дахин бодохгүй: preset / хадгалсан custom / шинэ custom
 * гурав өөр хөнгөлөлтийн эх сурвалжтай (0051 хувь, 0054 тогтмол үнэ,
 * дэлгүүрийн custom хувь) тул хуулбар тооцоо эрт орой зөрнө. Хэмжээ бүрийг
 * `priceCollectionLines`-аар — захиалга үүсгэхтэй ЯГ ИЖИЛ замаар — үнэлнэ.
 * Үнэлэгдээгүй хэмжээ (гишүүн дууссан, багц хаагдсан) `available: false`.
 */
export async function quoteBundleSizes(input: {
  collectionId: string | null;
  type: "base" | "custom";
  productIds: string[];
}): Promise<{ sizes: BundleSizeQuote[]; stock: Record<string, number> }> {
  const products = await fetchProducts();
  const byId = new Map(products.map((p) => [p.id, p]));
  const stock: Record<string, number> = {};
  for (const id of input.productIds) {
    const p = byId.get(id);
    if (p) stock[id] = p.soldOut ? 0 : p.availableMl;
  }

  const sizes = await Promise.all(
    BUNDLE_ML_SIZES.map(async (ml): Promise<BundleSizeQuote> => {
      const members = input.productIds.map((id) => {
        const v = byId.get(id)?.variants.find((x) => x.ml === ml);
        // «Хэмнэлт» үндсэн үнээс (priceCollectionLines-тэй ижил, task 8.2).
        return v
          ? { productId: id, variantId: v.id, price: memberUnitPrice(v) }
          : null;
      });
      const empty = {
        ml,
        available: false,
        price: 0,
        memberSum: 0,
        discountPct: 0,
        saleLabel: null,
        saleAmount: 0,
        members: [],
      };
      if (members.some((m) => m == null)) return empty;
      const resolved = members as NonNullable<(typeof members)[number]>[];
      const { lines, bundleEvents } = await priceCollectionLines([
        {
          collectionId: input.collectionId,
          type: input.type,
          ml,
          qty: 1,
          memberVariantIds: resolved.map((m) => m.variantId),
        },
      ]);
      if (lines.length === 0) return empty;
      const price = lines.reduce((sum, l) => sum + l.unitPrice, 0);
      const memberSum = resolved.reduce((sum, m) => sum + m.price, 0);
      return {
        ml,
        available: true,
        price,
        memberSum,
        discountPct:
          memberSum > 0
            ? Math.max(0, Math.round(((memberSum - price) / memberSum) * 100))
            : 0,
        saleLabel: bundleEvents[0]?.label ?? null,
        saleAmount: bundleEvents[0]?.saving ?? 0,
        members: resolved,
      };
    }),
  );
  return { sizes, stock };
}

/** productId → эх савны үлдэгдэл ml (`inventory.available_ml`). */
export type StockMap = Map<string, number>;

/** Мөрүүд бараа тус бүрээс хэдэн ml зарцуулж байгаа нийлбэр. */
export function mlByProduct(lines: readonly PricedLine[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const l of lines) {
    out.set(l.productId, (out.get(l.productId) ?? 0) + l.ml * l.qty);
  }
  return out;
}

/** Нэг мөр эх савны үлдэгдэлд багтахгүй байгаа нь. */
export interface StockShortage {
  productId: string;
  /** Сагсны мөрийн түлхүүр — багцын гишүүн дээр ч бөглөгдөнө. */
  variantId: string;
  name: string;
  brand: string;
  ml: number;
  /** Хүссэн тоо ширхэг. */
  qty: number;
  /** Үлдэгдэлд багтах дээд тоо ширхэг (0 бол огт болохгүй). */
  maxQty: number;
  availableMl: number;
  /** Багцын мөр бол багцын нэр — гишүүнийг дангаар нь багасгах боломжгүй. */
  collectionName?: string;
}

/**
 * Эх савны үлдэгдэлд БАГТАХГҮЙ мөрүүд.
 *
 * `variant_sellable()` (0095) нь «нэг ширхэг цутгах ml хүрэлцэх үү» гэсэн
 * асуулт тул үлдэгдэл 15ml байхад 10ml зарагдана — гэвч 10ml×2, эсвэл
 * 10ml + 5ml гэсэн хоёр мөр нийлээд савыг хэтрүүлнэ. Үүнийг өнөөдөр зөвхөн
 * `place_order` → `reserve_inventory` барьдаг ба хэрэглэгч аль барааг хэд
 * болгохоо мэдэхгүй ерөнхий алдаа авдаг.
 *
 * Мөрүүдийг ДАРААЛЛААР нь төсвөөс хасаж явна: төлбөртэй мөр эхэлж, бэлгийн
 * дээж сүүлд — `place_order`-ийн нөөц түгжих дараалалтай ижил.
 */
export function findStockShortages(
  lines: readonly PricedLine[],
  stock: ReadonlyMap<string, number>,
): StockShortage[] {
  const left = new Map<string, number>();
  const out: StockShortage[] = [];
  for (const l of lines) {
    const remainingMl = left.get(l.productId) ?? stock.get(l.productId) ?? 0;
    const need = l.ml * l.qty;
    if (need <= remainingMl) {
      left.set(l.productId, remainingMl - need);
      continue;
    }
    const maxQty = maxUnits({ ml: l.ml, sellable: true, remainingMl });
    out.push({
      productId: l.productId,
      variantId: l.variantId,
      name: l.name,
      brand: l.brand,
      ml: l.ml,
      qty: l.qty,
      maxQty,
      availableMl: stock.get(l.productId) ?? 0,
      ...(l.collectionName !== undefined
        ? { collectionName: l.collectionName }
        : {}),
    });
    // Багтах хэсгийг нь зарцуулсан гэж үзнэ — нэг барааны дараагийн мөр ч
    // үнэн зөв дүгнэгдэнэ.
    left.set(l.productId, remainingMl - l.ml * maxQty);
  }
  return out;
}

/**
 * Сагс эх савны үлдэгдлээс ИХ ml нэхэж байна. Аль бараа, хэд болгох ёстойг
 * нэрлэж буцаана — хэрэглэгч «зарим бараа дууссан» гэсэн ерөнхий мессежээс
 * юу засахаа таах шаардлагагүй.
 */
export class InsufficientStockError extends Error {
  constructor(readonly items: StockShortage[]) {
    super("Cart asks for more ml than the source bottles hold");
    this.name = "InsufficientStockError";
  }
}

/**
 * One or more cart lines point at a product/size the catalogue no longer has.
 * Carries the variant ids so the browser can strip exactly those lines.
 */
export class ItemsUnavailableError extends Error {
  constructor(readonly variantIds: string[]) {
    super("Cart contains items that no longer exist");
    this.name = "ItemsUnavailableError";
  }
}

/** A cart bundle no longer prices (deactivated / member missing / tampered). */
export class BundleUnavailableError extends Error {
  constructor() {
    super("Bundle can no longer be ordered");
    this.name = "BundleUnavailableError";
  }
}

export class UndeliverableZoneError extends Error {
  constructor(zone: string) {
    super(`Zone is not served: ${zone}`);
    this.name = "UndeliverableZoneError";
  }
}

/** What the shipping calculation needs from the checkout form. */
export type ShippingAddress = Pick<
  CheckoutInput,
  "shipZone" | "shipCity" | "shipDistrict" | "shipKhoroo"
>;

/**
 * Authoritative shipping zone + fee. Reads the admin's zone table (A10) — the
 * browser only ever *displays* a fee, it never gets to decide one.
 *
 * Where the admin has mapped the customer's хороо / сум to a zone (B5b), that
 * mapping wins over the dropdown, so nobody pays А-бүс rates for a Б-бүс
 * address. Throws for zones we don't serve so an undeliverable order can't
 * slip through with fee 0.
 */
export async function resolveShipping(
  address: ShippingAddress,
): Promise<{ zone: string; fee: number }> {
  const settings = await getShippingSettings();
  const zones = settings.zones?.length ? settings.zones : [...SHIPPING_ZONES];

  const mapped = resolveZone(zones, {
    city: address.shipCity,
    district: address.shipDistrict,
    khoroo: address.shipKhoroo,
  });
  // A countryside address with no explicit rule always prices as the rural
  // zone — the customer's dropdown pick must not undercut it with a city fee.
  const ruralFallback =
    address.shipCity && address.shipCity !== "Улаанбаатар"
      ? zones.find((z) => z.remote && z.deliverable !== false)
      : undefined;
  const zone =
    mapped ?? (ruralFallback ? zoneKey(ruralFallback) : address.shipZone);

  // Match on the stable code so a renamed zone still prices correctly; older
  // orders/clients that send a zone name are still found through zoneKey().
  const found = zones.find((z) => zoneKey(z) === zone);
  if (found && found.deliverable === false) {
    throw new UndeliverableZoneError(zone);
  }
  // Every order pays its delivery fee — the free-shipping tier was removed on
  // the client's instruction (questions.md «Борлуулалт бодох арга»).
  // Unknown zone (stale client, renamed setting) falls back to the first
  // deliverable zone rather than to free shipping.
  const fallback = zones.find((z) => z.deliverable !== false);
  return { zone, fee: found?.fee ?? fallback?.fee ?? 0 };
}

export async function computeSummary(
  input: Pick<CheckoutInput, "items" | "collections"> & ShippingAddress,
): Promise<OrderSummary> {
  const requestedBundles = input.collections ?? [];
  const [itemResult, bundleResult] = await Promise.all([
    priceLines(input.items),
    priceCollectionLines(requestedBundles),
  ]);
  // Same rule as a vanished bundle below: fail loudly, naming the lines the
  // customer has to drop, instead of pricing an order they never assembled.
  if (itemResult.missing.length > 0) {
    throw new ItemsUnavailableError(itemResult.missing.map((i) => i.variantId));
  }
  // A bundle that failed re-validation (deactivated, member gone, tampered)
  // must fail the order loudly — silently charging for the rest would ship an
  // order the customer didn't ask for.
  if (bundleResult.pricedBundles < requestedBundles.length) {
    throw new BundleUnavailableError();
  }
  const lines = [...itemResult.lines, ...bundleResult.lines];
  // Хэмжээ тус бүр «зарагдана» гээд нийлбэр нь эх савыг хэтрүүлж болно
  // (10ml×2, эсвэл 10ml + 5ml). Үүнийг энд барихгүй бол хэрэглэгч бүх
  // маягтаа бөглөж дуусаад place_order-ийн ерөнхий алдаанд унана.
  const stock: StockMap = new Map([...itemResult.stock, ...bundleResult.stock]);
  const shortages = findStockShortages(lines, stock);
  if (shortages.length > 0) throw new InsufficientStockError(shortages);
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const { zone, fee: shippingFee } = await resolveShipping(input);
  // The coupon discount is applied inside place_order, which re-validates the
  // code against the buyer; this preview stays at 0.
  const discount = 0;
  const total = Math.max(subtotal + shippingFee - discount, 0);
  return {
    lines,
    subtotal,
    shipZone: zone,
    shippingFee,
    discount,
    total,
  };
}

export interface PlacedOrder {
  orderNo: string;
  total: number;
  paymentMethod: CheckoutInput["paymentMethod"];
}
