"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ExtraInventoryMode } from "@/db/types";
import { applyLivePrices, type LivePrices } from "./live-prices";

export interface CartItem {
  /** Stable line key: the variant id. */
  key: string;
  productId: string;
  slug: string;
  name: string;
  brand: string;
  variantId: string;
  ml: number;
  /** Бодитоор төлөх нэгж үнэ (хямдралтай бол хямдарсан). */
  unitPrice: number;
  /**
   * Үндсэн үнэ — задаргааны «Нийт үндсэн үнэ» ба хямдралын мөрөнд. Хуучин
   * сагсанд байхгүй: тэр үед `unitPrice`-тэй тэнцүү гэж үзнэ, сагс нээгдэхэд
   * `applyLivePrices` нөхнө.
   */
  basePrice?: number;
  /**
   * Арга хэмжээний нэр (`Black Friday`), гар хямдрал бол null. Задаргаанд
   * хямдралыг эх сурвалжаар нь бүлэглэнэ.
   */
  saleLabel?: string | null;
  qty: number;
  image: string | null;
}

/**
 * Нэмэлт бараа (extras-shop-plan §10) — хайрцаг, сав, шил. Үнэртний мөрөөс
 * тусдаа: ml-гүй, багцад ордоггүй. Түлхүүр нь хувилбарын id.
 *
 * `unitPrice` нь сагсанд нэмсэн мөчийн үнэ — захиалахад «харсан үнэ»
 * (`expectedUnitPrice`) болж явна; сангийнх өөр бол сервер чимээгүй
 * солихгүй, шинэ үнийг буцаана (EXTRA_PRICE_CHANGED).
 */
export interface CartExtra {
  key: string;
  extraVariantId: string;
  extraId: string;
  slug: string;
  name: string;
  /** «Хар», «Ягаан 10ml», «18 / 100ml»; ганц хувилбартай бол хоосон. */
  label: string;
  categoryName: string;
  mode: ExtraInventoryMode;
  unitPrice: number;
  qty: number;
  image: string | null;
  /**
   * Хэрэглэсэн барааны зөвшөөрөл шаардах уу (хоосон шил, үлдэгдэлтэй шил;
   * 0153). Хуучин сагсанд байхгүй — тэр үед сервер хэлж, checkout асууна.
   */
  requiresConsent?: boolean;
  /**
   * Бүтэн (лацтай) үнэртэн эсэх (`bottleKind` = sealed). Туг
   * `coupon_sealed_exclusion` асаалттай үед checkout зөвхөн ийм мөртэй бол
   * купоны хэсгийг нууна. Хуучин сагсанд байхгүй — серверийн
   * `excludedVariantIds` нөхнө.
   */
  sealed?: boolean;
}

/** The size a line can be switched to, as offered by the product page/API. */
export interface CartVariant {
  variantId: string;
  ml: number;
  unitPrice: number;
  /** Шинэ хэмжээний үндсэн үнэ — байхгүй бол `unitPrice` гэж үзнэ. */
  basePrice?: number;
  saleLabel?: string | null;
}

/**
 * Багцыг өөр хэмжээ рүү шилжүүлэхэд солигдох хэсэг — гишүүн бүрийн variant,
 * үнэ ба багцын үнэ хамт солигдоно (серверийн `quoteBundleSizes`-аас).
 */
export type CartCollectionSize = Pick<
  CartCollection,
  "ml" | "members" | "unitPrice" | "discountPct"
>;

/**
 * Төлбөрийн хуудасны «Засах» dialog-ийн нэг хадгалалт: хэмжээ ба тоо ширхэг
 * НЭГ бичилтээр. Хоёр тусдаа action (`setVariant` → `setQty`) дараалуулбал
 * хэмжээ солиход түлхүүр өөрчлөгдөж, хоёр дахь нь хуучин түлхүүрээр алга
 * болсон мөрийг хайна.
 */
export interface ItemEdit {
  variant: CartVariant;
  qty: number;
}
export interface CollectionEdit {
  size: CartCollectionSize;
  qty: number;
}

export interface AppliedCoupon {
  code: string;
  discount: number;
  /** Хувийн купоны хувь — тооцооны «Купон (10%)» мөр. Мөнгөн купонд null. */
  pct?: number | null;
  /**
   * `discount`-ийг сервер ямар барааны дүн дээр бодсон бэ. Хувийн купоны
   * хөнгөлөлтийг дүн өөрчлөгдөхөд (бэлгийн боодол нэмэх г.м.) дахин шалгалт
   * ирэхийг хүлээлгүй шууд бодоход хэрэглэнэ (`couponDiscount`).
   */
  base?: number;
  /**
   * Купонд хамрагдахгүй нэмэлт барааны хувилбарууд (бүтэн сав, 0238) —
   * сервер хэлнэ. Тоо ширхэг өөрчлөгдөхөд хамрагдах дүнг шууд бодоход.
   */
  excluded?: string[];
}

/** One member line inside a bundle sitting in the cart. */
export interface CartCollectionMember {
  productId: string;
  variantId: string;
  slug: string;
  name: string;
  brand: string;
  image: string | null;
  /** Member price at the bundle ml (pre-discount snapshot). */
  price: number;
}

/** A base or custom bundle in the cart — rendered and edited as one group. */
export interface CartCollection {
  /** Stable key: bundle identity + ml, so identical configs merge. */
  key: string;
  collectionId: string | null;
  type: "base" | "custom";
  slug: string;
  name: string;
  image: string | null;
  discountPct: number;
  ml: number;
  members: CartCollectionMember[];
  /** Discounted bundle price. */
  unitPrice: number;
  qty: number;
  /**
   * LIVE арга хэмжээний нэр (16.7) — багц event-д орсон бол задаргааны
   * «<Event нэр>» мөр. Event-гүй / туг хаалттай / хуучин сагс бол байхгүй.
   */
  saleLabel?: string | null;
  /** Event-ийн хэмнэлт, 1 ширхэг (₮) — багцын хэмнэлт бүхэлдээ (0201). */
  saleAmount?: number;
}

/**
 * «Захиалах» дарсан мөр — сагсанд ОРДОГГҮЙ, зөвхөн төлбөрийн хуудсанд
 * шилждэг тусдаа сагс. Buy Now гэдэг салбарын хэмжээнд «сагсыг тойрч, зөвхөн
 * энэ бараа» гэсэн утгатай (Amazon «Buy Now», Shopify «Buy it now»): хэрэглэгч
 * захиалахаа болиход сагс нь дарахын өмнөх хэвээрээ үлдэх ёстой.
 *
 * localStorage-д хадгалагдана — QPay руу гараад буцаж ирэх, хуудас сэргээх нь
 * захиалгыг алдах шалтгаан болох ёсгүй.
 */
export type BuyNowLine =
  | {
      kind: "item";
      item: CartItem;
      /**
       * Үнэртний хуудсанд хамт сонгосон бэлгийн боодол (хайрцаг, уут) —
       * «Захиалах» сагсыг тойрдог тул сагсанд биш, энэ мөртэй хамт явна.
       */
      addOns?: CartExtra[];
    }
  | { kind: "collection"; collection: CartCollection }
  | { kind: "extra"; extra: CartExtra };

interface CartState {
  items: CartItem[];
  collections: CartCollection[];
  extras: CartExtra[];
  /** Идэвхтэй «Захиалах» мөр, байвал төлбөрийн хуудас зөвхөн үүнийг авна. */
  buyNow: BuyNowLine | null;
  /**
   * Lines the customer has *unchecked*, by line key — not the checked ones.
   * Stored as the complement so a newly added line is selected without the
   * add path having to touch selection, and so an older persisted cart (which
   * has no such field) starts out fully selected.
   */
  excludedItems: string[];
  excludedCollections: string[];
  excludedExtras: string[];
  coupon: AppliedCoupon | null;
  add: (item: Omit<CartItem, "key" | "qty">, qty?: number) => void;
  /**
   * «Захиалах» — сагсыг огт хөндөхгүйгээр шууд төлбөрийн хуудас руу.
   *
   * Мөр `items`-д ордоггүй тул: дахин дархад тоо ширхэг өсөхгүй, сагсанд
   * хэвтэж байсан бараа дагаж төлөгдөхгүй, захиалахаа больсон бол сагсанд
   * юу ч нэмэгдээгүй байна.
   */
  startBuyNow: (
    item: Omit<CartItem, "key" | "qty">,
    qty?: number,
    /** Хамт явах нэмэлт бараа (бэлгийн боодол) — тус бүр 1 ширхэг. */
    addOns?: Omit<CartExtra, "key" | "qty">[],
  ) => void;
  /**
   * «Захиалах» (үнэртэн) мөрөнд бэлгийн боодол нэмнэ — төлбөрийн хуудасны
   * «Бэлгийн боодол». Нэг захиалга — боодол бүр 1 ширхэг. Хасахдаа `removeExtra`.
   */
  addBuyNowAddOn: (extra: Omit<CartExtra, "key" | "qty">) => void;
  remove: (key: string) => void;
  /**
   * Мөрийн тоо ширхэг. `max` нь эх савны үлдэгдэлд багтах дээд тоо
   * (`maxUnits`, sellable.ts) — үлдэгдлийг ӨӨРИЙГ нь сагсанд хадгалдаггүй
   * (persist хийгддэг тул долоо хоногийн дараа худал болно), тиймээс
   * хязгаарыг дуудагч тал бүрд нь дамжуулна.
   */
  setQty: (key: string, qty: number, max?: number) => void;
  /** Swap a line to a different ml of the same product (todo.md B5). */
  setVariant: (key: string, variant: CartVariant) => void;
  addCollection: (
    collection: Omit<CartCollection, "key" | "qty">,
    qty?: number,
  ) => void;
  /** Багцын «Захиалах» — `startBuyNow`-тэй ижил дүрэм. */
  startBuyNowCollection: (
    collection: Omit<CartCollection, "key" | "qty">,
    qty?: number,
  ) => void;
  /** «Захиалах» мөрийг хаях — сагснаас захиалга үргэлжлүүлэхэд дуудагдана. */
  clearBuyNow: () => void;
  /**
   * «Захиалах» мөрийн тоо ширхэг — төлбөрийн хуудаснаас засна (клиент,
   * 2026-09 UG). Сагсанд хүрэхгүй: тэр мөр сагсанд хэзээ ч ороогүй.
   */
  setBuyNowQty: (qty: number, max?: number) => void;
  /** «Захиалах» (дан ус) мөрийн хэмжээ солих — `setVariant`-ийн buy-now хувилбар. */
  setBuyNowVariant: (variant: CartVariant) => void;
  removeCollection: (key: string) => void;
  /** Багцын тоо ширхэг. `max` — `setQty`-тай ижил утгатай. */
  setCollectionQty: (key: string, qty: number, max?: number) => void;
  /**
   * Мөрийн хэмжээ + тоог зэрэг хадгалах (`ItemEdit`). Шинэ хэмжээ сагсанд
   * аль хэдийн байвал `setVariant`-ийн адил нэг мөр болж нийлнэ.
   */
  editItem: (key: string, edit: ItemEdit) => void;
  /** Багцын хэмжээ + тоо — ижил багц тэр хэмжээгээр байвал нийлнэ. */
  editCollection: (key: string, edit: CollectionEdit) => void;
  /** «Захиалах» мөрийг засах — сагсанд хүрэхгүй. */
  editBuyNow: (edit: ItemEdit | CollectionEdit) => void;
  /** Check/uncheck one product line for ordering. */
  setItemSelected: (key: string, selected: boolean) => void;
  /** Check/uncheck one bundle line for ordering. */
  setCollectionSelected: (key: string, selected: boolean) => void;
  /**
   * Check/uncheck every line at once (сагсны «Бүгдийг сонгох»). `except` —
   * сонгох үед ч чагтгүй үлдэх мөрүүд (захиалж болохгүй болсон мөр).
   */
  setAllSelected: (
    selected: boolean,
    except?: { items?: string[]; collections?: string[]; extras?: string[] },
  ) => void;
  /** Drop only the checked lines — what an order takes out of the cart. */
  removeSelected: () => void;
  /** Захиалга амжилттай болсны дараах цэвэрлэгээ (аль ч зам байсан). */
  clearOrdered: () => void;
  setCoupon: (coupon: AppliedCoupon | null) => void;
  clear: () => void;
  /**
   * Нэмэлт бараа нэмэх. `max` — зарах боломжтой тоо (байвал). Үлдэгдэлтэй
   * шил ганц ширхэг тул 1-ээс хэтрэхгүй.
   */
  addExtra: (
    extra: Omit<CartExtra, "key" | "qty">,
    qty?: number,
    max?: number,
  ) => void;
  /** Нэмэлт барааны «Захиалах» — сагсыг тойрно (`startBuyNow`-тэй ижил дүрэм). */
  startBuyNowExtra: (
    extra: Omit<CartExtra, "key" | "qty">,
    qty?: number,
  ) => void;
  removeExtra: (key: string) => void;
  setExtraQty: (key: string, qty: number, max?: number) => void;
  setExtraSelected: (key: string, selected: boolean) => void;
  /** Сервер шинэ үнэ хэлсэн (EXTRA_PRICE_CHANGED) — сагс, «Захиалах» мөр хоёулаа. */
  setExtraPrices: (prices: Record<string, number>) => void;
  /**
   * Сагсны мөрүүдийг ОДООГИЙН үнээр шинэчилнэ (хямдрал дууссан г.м.).
   * Төлөх үнэ нь өөрчлөгдсөн мөрүүдийн нэрийг буцаана.
   */
  applyLivePrices: (live: LivePrices) => string[];
}

/** Үлдэгдэлтэй шил (эх шил) — ганц ширхэг. */
function extraCap(mode: ExtraInventoryMode, max?: number): number | undefined {
  return mode === "leftover_liquid" ? 1 : max;
}

/**
 * Identity of a bundle config: same collection + ml folds together.
 * A custom bundle has no collectionId, so its identity is its member set —
 * otherwise two different custom bundles at the same ml would merge and the
 * second one's members would silently vanish (audit R1).
 */
function collectionKey(c: Omit<CartCollection, "key" | "qty">): string {
  const identity =
    c.collectionId ??
    `custom-${c.members
      .map((m) => m.variantId)
      .sort()
      .join("+")}`;
  return [identity, c.ml].join(":");
}

/**
 * 1-ээс дээш, үлдэгдэлд багтах тоо. `max` өгөөгүй (эсвэл мэдэгдэхгүй) бол
 * зөвхөн доод хязгаар үйлчилнэ — сүлжээ унасан үед сагсыг буруу түгжихээс
 * серверийн шалгалт руу оруулах нь дээр.
 */
/**
 * Мөрийн хэмжээг солих. Өөр хэмжээ рүү шилжвэл хуучин хэмжээний үндсэн үнэ,
 * хямдралын шошго дагаж үлдэх ёсгүй — шинэ хэмжээнийхээр (мэдэгдэхгүй бол
 * хоосон; сагс нээгдэхэд `applyLivePrices` нөхнө).
 */
function swapVariant<T extends CartItem>(line: T, variant: CartVariant): T {
  if (variant.variantId === line.variantId) return { ...line, ...variant };
  return {
    ...line,
    ...variant,
    basePrice: variant.basePrice,
    saleLabel: variant.saleLabel ?? null,
  };
}

function clampQty(qty: number, max?: number): number {
  const capped = max != null && Number.isFinite(max) ? Math.min(qty, max) : qty;
  return Math.max(1, capped);
}

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      collections: [],
      extras: [],
      buyNow: null,
      excludedItems: [],
      excludedCollections: [],
      excludedExtras: [],
      coupon: null,
      addExtra: (extra, qty = 1, max) =>
        set((state) => {
          const key = extra.extraVariantId;
          const cap = extraCap(extra.mode, max);
          const existing = state.extras.find((e) => e.key === key);
          const excludedExtras = state.excludedExtras.filter((k) => k !== key);
          if (existing) {
            return {
              excludedExtras,
              extras: state.extras.map((e) =>
                e.key === key
                  ? {
                      ...e,
                      ...extra,
                      key,
                      qty: clampQty(e.qty + qty, cap),
                    }
                  : e,
              ),
            };
          }
          return {
            excludedExtras,
            extras: [
              ...state.extras,
              { ...extra, key, qty: clampQty(qty, cap) },
            ],
          };
        }),
      startBuyNowExtra: (extra, qty = 1) =>
        set({
          buyNow: {
            kind: "extra",
            extra: {
              ...extra,
              key: extra.extraVariantId,
              qty: clampQty(qty, extraCap(extra.mode)),
            },
          },
        }),
      removeExtra: (key) =>
        set((state) => ({
          extras: state.extras.filter((e) => e.key !== key),
          excludedExtras: state.excludedExtras.filter((k) => k !== key),
          buyNow:
            state.buyNow?.kind === "extra" && state.buyNow.extra.key === key
              ? null
              : mapAddOns(state.buyNow, (a) => a.filter((e) => e.key !== key)),
        })),
      setExtraQty: (key, qty, max) =>
        set((state) => ({
          extras: state.extras.map((e) =>
            e.key === key
              ? { ...e, qty: clampQty(qty, extraCap(e.mode, max)) }
              : e,
          ),
          buyNow:
            state.buyNow?.kind === "extra" && state.buyNow.extra.key === key
              ? {
                  kind: "extra",
                  extra: {
                    ...state.buyNow.extra,
                    qty: clampQty(qty, extraCap(state.buyNow.extra.mode, max)),
                  },
                }
              : mapAddOns(state.buyNow, (a) =>
                  a.map((e) =>
                    e.key === key
                      ? { ...e, qty: clampQty(qty, extraCap(e.mode, max)) }
                      : e,
                  ),
                ),
        })),
      setExtraSelected: (key, selected) =>
        set((state) => ({
          excludedExtras: selected
            ? state.excludedExtras.filter((k) => k !== key)
            : state.excludedExtras.includes(key)
              ? state.excludedExtras
              : [...state.excludedExtras, key],
        })),
      setExtraPrices: (prices) =>
        set((state) => ({
          extras: state.extras.map((e) =>
            prices[e.key] != null ? { ...e, unitPrice: prices[e.key] } : e,
          ),
          buyNow:
            state.buyNow?.kind === "extra" &&
            prices[state.buyNow.extra.key] != null
              ? {
                  kind: "extra",
                  extra: {
                    ...state.buyNow.extra,
                    unitPrice: prices[state.buyNow.extra.key],
                  },
                }
              : mapAddOns(state.buyNow, (a) =>
                  a.map((e) =>
                    prices[e.key] != null
                      ? { ...e, unitPrice: prices[e.key] }
                      : e,
                  ),
                ),
        })),
      applyLivePrices: (live) => {
        const next = applyLivePrices(get(), live);
        const state = get();
        if (
          next.items !== state.items ||
          next.collections !== state.collections ||
          next.buyNow !== state.buyNow
        ) {
          set({
            items: next.items,
            collections: next.collections,
            buyNow: next.buyNow,
          });
        }
        return next.changed;
      },
      add: (item, qty = 1) =>
        set((state) => {
          const key = item.variantId;
          const existing = state.items.find((i) => i.key === key);
          // Adding a line is a buying intent, so it always comes back checked
          // even if the same line was unchecked earlier.
          const excludedItems = state.excludedItems.filter((k) => k !== key);
          if (existing) {
            return {
              excludedItems,
              items: state.items.map((i) =>
                i.key === key ? { ...i, qty: i.qty + qty } : i,
              ),
            };
          }
          return {
            excludedItems,
            items: [...state.items, { ...item, key, qty }],
          };
        }),
      startBuyNow: (item, qty = 1, addOns) =>
        set({
          buyNow: {
            kind: "item",
            item: { ...item, key: item.variantId, qty },
            ...(addOns?.length
              ? {
                  addOns: addOns.map((e) => ({
                    ...e,
                    key: e.extraVariantId,
                    qty: 1,
                  })),
                }
              : {}),
          },
        }),
      addBuyNowAddOn: (extra) =>
        set((state) => {
          const b = state.buyNow;
          if (b?.kind !== "item") return state;
          const addOns = b.addOns ?? [];
          if (addOns.some((e) => e.key === extra.extraVariantId)) return state;
          return {
            buyNow: {
              ...b,
              addOns: [
                ...addOns,
                { ...extra, key: extra.extraVariantId, qty: 1 },
              ],
            },
          };
        }),
      remove: (key) =>
        set((state) => ({
          items: state.items.filter((i) => i.key !== key),
          excludedItems: state.excludedItems.filter((k) => k !== key),
          // Худалдаанаас хасагдсан бараа «Захиалах» мөр байсан ч мөн адил
          // унана — эс бөгөөс төлбөрийн хуудас байхгүй барааг харуулсаар байна.
          buyNow:
            state.buyNow?.kind === "item" && state.buyNow.item.key === key
              ? null
              : state.buyNow,
        })),
      setQty: (key, qty, max) =>
        set((state) => ({
          items: state.items
            .map((i) => (i.key === key ? { ...i, qty: clampQty(qty, max) } : i))
            .filter((i) => i.qty > 0),
        })),
      setVariant: (key, variant) =>
        set((state) => {
          const index = state.items.findIndex((i) => i.key === key);
          if (index < 0) return state;
          const nextKey = variant.variantId;
          if (state.items[index].key === nextKey) return state;
          // The target size may already be in the cart; fold the two lines
          // together instead of leaving a duplicate key behind. Rewriting the
          // line in place keeps it where the customer is looking.
          const dupe = state.items.findIndex((i) => i.key === nextKey);
          // Selection is keyed by variant id, so a size swap has to carry the
          // checkbox across to the new key — otherwise an unchecked line comes
          // back checked just because its size changed.
          const wasExcluded = state.excludedItems.includes(key);
          const excludedItems = state.excludedItems.filter(
            (k) => k !== key && k !== nextKey,
          );
          return {
            excludedItems: wasExcluded
              ? [...excludedItems, nextKey]
              : excludedItems,
            items: state.items
              .map((i, n) =>
                n === index
                  ? {
                      ...swapVariant(i, variant),
                      key: nextKey,
                      qty: i.qty + (dupe >= 0 ? state.items[dupe].qty : 0),
                    }
                  : i,
              )
              .filter((_, n) => n !== dupe),
          };
        }),
      addCollection: (collection, qty = 1) =>
        set((state) => {
          const key = collectionKey(collection);
          const existing = state.collections.find((c) => c.key === key);
          const excludedCollections = state.excludedCollections.filter(
            (k) => k !== key,
          );
          if (existing) {
            return {
              excludedCollections,
              collections: state.collections.map((c) =>
                c.key === key ? { ...c, qty: c.qty + qty } : c,
              ),
            };
          }
          return {
            excludedCollections,
            collections: [...state.collections, { ...collection, key, qty }],
          };
        }),
      startBuyNowCollection: (collection, qty = 1) =>
        set({
          buyNow: {
            kind: "collection",
            collection: { ...collection, key: collectionKey(collection), qty },
          },
        }),
      clearBuyNow: () => set({ buyNow: null }),
      setBuyNowQty: (qty, max) =>
        set((state) => {
          const b = state.buyNow;
          if (!b) return state;
          return {
            buyNow:
              b.kind === "item"
                ? { ...b, item: { ...b.item, qty: clampQty(qty, max) } }
                : b.kind === "extra"
                  ? {
                      ...b,
                      extra: {
                        ...b.extra,
                        qty: clampQty(qty, extraCap(b.extra.mode, max)),
                      },
                    }
                  : {
                      ...b,
                      collection: { ...b.collection, qty: clampQty(qty, max) },
                    },
          };
        }),
      setBuyNowVariant: (variant) =>
        set((state) => {
          const b = state.buyNow;
          if (b?.kind !== "item") return state;
          return {
            buyNow: {
              kind: "item",
              item: { ...swapVariant(b.item, variant), key: variant.variantId },
            },
          };
        }),
      removeCollection: (key) =>
        set((state) => ({
          collections: state.collections.filter((c) => c.key !== key),
          excludedCollections: state.excludedCollections.filter(
            (k) => k !== key,
          ),
        })),
      setCollectionQty: (key, qty, max) =>
        set((state) => ({
          collections: state.collections
            .map((c) => (c.key === key ? { ...c, qty: clampQty(qty, max) } : c))
            .filter((c) => c.qty > 0),
        })),
      editItem: (key, { variant, qty }) =>
        set((state) => {
          const index = state.items.findIndex((i) => i.key === key);
          if (index < 0) return state;
          const nextKey = variant.variantId;
          const dupe =
            nextKey === key
              ? -1
              : state.items.findIndex((i) => i.key === nextKey);
          // Сонголт variant id-аар түлхүүрлэгдсэн — хэмжээ солиход чагт
          // шинэ түлхүүр рүү дагаж шилжинэ (`setVariant`-тай ижил).
          const wasExcluded = state.excludedItems.includes(key);
          const excludedItems = state.excludedItems.filter(
            (k) => k !== key && k !== nextKey,
          );
          return {
            excludedItems: wasExcluded
              ? [...excludedItems, nextKey]
              : excludedItems,
            items: state.items
              .map((i, n) =>
                n === index
                  ? {
                      ...swapVariant(i, variant),
                      key: nextKey,
                      qty:
                        clampQty(qty) + (dupe >= 0 ? state.items[dupe].qty : 0),
                    }
                  : i,
              )
              .filter((_, n) => n !== dupe),
          };
        }),
      editCollection: (key, { size, qty }) =>
        set((state) => {
          const index = state.collections.findIndex((c) => c.key === key);
          if (index < 0) return state;
          const next = { ...state.collections[index], ...size };
          const nextKey = collectionKey(next);
          const dupe =
            nextKey === key
              ? -1
              : state.collections.findIndex((c) => c.key === nextKey);
          const wasExcluded = state.excludedCollections.includes(key);
          const excludedCollections = state.excludedCollections.filter(
            (k) => k !== key && k !== nextKey,
          );
          return {
            excludedCollections: wasExcluded
              ? [...excludedCollections, nextKey]
              : excludedCollections,
            collections: state.collections
              .map((c, n) =>
                n === index
                  ? {
                      ...next,
                      key: nextKey,
                      qty:
                        clampQty(qty) +
                        (dupe >= 0 ? state.collections[dupe].qty : 0),
                    }
                  : c,
              )
              .filter((_, n) => n !== dupe),
          };
        }),
      editBuyNow: (edit) =>
        set((state) => {
          const b = state.buyNow;
          if (!b) return state;
          if (b.kind === "item" && "variant" in edit) {
            return {
              buyNow: {
                kind: "item",
                item: {
                  ...swapVariant(b.item, edit.variant),
                  key: edit.variant.variantId,
                  qty: clampQty(edit.qty),
                },
              },
            };
          }
          if (b.kind === "collection" && "size" in edit) {
            const next = { ...b.collection, ...edit.size };
            return {
              buyNow: {
                kind: "collection",
                collection: {
                  ...next,
                  key: collectionKey(next),
                  qty: clampQty(edit.qty),
                },
              },
            };
          }
          return state;
        }),
      setItemSelected: (key, selected) =>
        set((state) => ({
          excludedItems: selected
            ? state.excludedItems.filter((k) => k !== key)
            : state.excludedItems.includes(key)
              ? state.excludedItems
              : [...state.excludedItems, key],
        })),
      setCollectionSelected: (key, selected) =>
        set((state) => ({
          excludedCollections: selected
            ? state.excludedCollections.filter((k) => k !== key)
            : state.excludedCollections.includes(key)
              ? state.excludedCollections
              : [...state.excludedCollections, key],
        })),
      setAllSelected: (selected, except) =>
        set((state) =>
          selected
            ? {
                excludedItems: state.items
                  .filter((i) => except?.items?.includes(i.key))
                  .map((i) => i.key),
                excludedCollections: state.collections
                  .filter((c) => except?.collections?.includes(c.key))
                  .map((c) => c.key),
                excludedExtras: state.extras
                  .filter((e) => except?.extras?.includes(e.key))
                  .map((e) => e.key),
              }
            : {
                excludedItems: state.items.map((i) => i.key),
                excludedCollections: state.collections.map((c) => c.key),
                excludedExtras: state.extras.map((e) => e.key),
              },
        ),
      removeSelected: () =>
        set((state) => ({
          items: state.items.filter((i) => state.excludedItems.includes(i.key)),
          collections: state.collections.filter((c) =>
            state.excludedCollections.includes(c.key),
          ),
          // Every surviving line was excluded, so nothing stays checked and
          // the exclusion lists have to be rebuilt, not carried over.
          excludedItems: state.items
            .filter((i) => state.excludedItems.includes(i.key))
            .map((i) => i.key),
          excludedCollections: state.collections
            .filter((c) => state.excludedCollections.includes(c.key))
            .map((c) => c.key),
          extras: state.extras.filter((e) =>
            state.excludedExtras.includes(e.key),
          ),
          excludedExtras: state.extras
            .filter((e) => state.excludedExtras.includes(e.key))
            .map((e) => e.key),
          // A coupon was validated against the ordered subtotal; what is left
          // in the cart is a different basket.
          coupon: null,
        })),
      clearOrdered: () =>
        set((state) => {
          // «Захиалах» замаар ирсэн бол сагснаас юу ч хасагдахгүй — тэр мөр
          // сагсанд хэзээ ч ороогүй.
          if (state.buyNow) return { buyNow: null, coupon: null };
          return {
            items: state.items.filter((i) =>
              state.excludedItems.includes(i.key),
            ),
            collections: state.collections.filter((c) =>
              state.excludedCollections.includes(c.key),
            ),
            excludedItems: state.items
              .filter((i) => state.excludedItems.includes(i.key))
              .map((i) => i.key),
            excludedCollections: state.collections
              .filter((c) => state.excludedCollections.includes(c.key))
              .map((c) => c.key),
            extras: state.extras.filter((e) =>
              state.excludedExtras.includes(e.key),
            ),
            excludedExtras: state.extras
              .filter((e) => state.excludedExtras.includes(e.key))
              .map((e) => e.key),
            coupon: null,
          };
        }),
      setCoupon: (coupon) => set({ coupon }),
      clear: () =>
        set({
          items: [],
          collections: [],
          extras: [],
          buyNow: null,
          excludedItems: [],
          excludedCollections: [],
          excludedExtras: [],
          coupon: null,
        }),
    }),
    {
      name: "vonscent-cart",
      // v1 (0145): нэмэлт бараа. Хуучин сагсанд `extras` байхгүй — хоосноор
      // эхэлнэ, бусад мөр хэвээр.
      version: 1,
      migrate: (persisted) => {
        const s = (persisted ?? {}) as Partial<CartState>;
        return {
          ...s,
          extras: Array.isArray(s.extras) ? s.extras : [],
          excludedExtras: Array.isArray(s.excludedExtras)
            ? s.excludedExtras
            : [],
        } as CartState;
      },
    },
  ),
);

/** Selectors */

/**
 * Тогтмол хоосон массив: zustand селектор бүр шинэ `[]` буцаавал сонголт
 * болгонд шинэ лавлагаа гарч, дахин render хязгааргүй давтагдана.
 */
const EMPTY_ITEMS: CartItem[] = [];
const EMPTY_COLLECTIONS: CartCollection[] = [];
const EMPTY_EXTRAS: CartExtra[] = [];

/**
 * Сагсны МӨРИЙН тоо (чагттай эсэхээс үл хамааран) — толгойн badge ба
 * «Таны сагс (n)». Ширхгийн нийлбэр биш: 5 ширхэгтэй ганц мөр «5» гэж
 * харагдаад, сагсаа нээхэд ганц бараа, «1/1» тоолууртай зөрдөг байв.
 */
export const selectCount = (s: CartState) =>
  s.items.length + s.collections.length + s.extras.length;

export const isItemSelected = (s: CartState, key: string) =>
  !s.excludedItems.includes(key);
export const isCollectionSelected = (s: CartState, key: string) =>
  !s.excludedCollections.includes(key);

/** Checked product lines — the ones an order is built from. */
export const selectedItems = (s: CartState) =>
  s.items.filter((i) => !s.excludedItems.includes(i.key));
/** Checked bundle lines. */
export const selectedCollections = (s: CartState) =>
  s.collections.filter((c) => !s.excludedCollections.includes(c.key));
/** Checked extra lines. */
export const selectedExtras = (s: CartState) =>
  s.extras.filter((e) => !s.excludedExtras.includes(e.key));
export const isExtraSelected = (s: CartState, key: string) =>
  !s.excludedExtras.includes(key);

/** Units the customer is about to order (checked lines only). */
export const selectSelectedCount = (s: CartState) =>
  selectedItems(s).reduce((n, i) => n + i.qty, 0) +
  selectedCollections(s).reduce((n, c) => n + c.qty, 0) +
  selectedExtras(s).reduce((n, e) => n + e.qty, 0);

/**
 * Payable subtotal: **checked lines only**. Everything downstream — coupon
 * validation, delivery estimate, the order itself — is about what is being
 * bought, so an unchecked line must not show up in any total.
 */
export const selectSubtotal = (s: CartState) =>
  selectedItems(s).reduce((sum, i) => sum + i.unitPrice * i.qty, 0) +
  selectedCollections(s).reduce((sum, c) => sum + c.unitPrice * c.qty, 0) +
  selectedExtras(s).reduce((sum, e) => sum + e.unitPrice * e.qty, 0);

/**
 * Төлбөрийн хуудсанд орох мөрүүд.
 *
 * «Захиалах» идэвхтэй бол зөвхөн тэр мөр — сагсанд юу байгаа нь хамаагүй.
 * Үгүй бол сагснаас чагтласан мөрүүд.
 */
export const selectCheckoutItems = (s: CartState) =>
  s.buyNow
    ? s.buyNow.kind === "item"
      ? [s.buyNow.item]
      : EMPTY_ITEMS
    : selectedItems(s);
export const selectCheckoutCollections = (s: CartState) =>
  s.buyNow
    ? s.buyNow.kind === "collection"
      ? [s.buyNow.collection]
      : EMPTY_COLLECTIONS
    : selectedCollections(s);
export const selectCheckoutExtras = (s: CartState) =>
  s.buyNow ? buyNowExtras(s.buyNow) : selectedExtras(s);

/** «Захиалах» мөрөөр явах нэмэлт бараа: нэмэлт бараа өөрөө, эсвэл үнэртний бэлгийн боодол. */
export function buyNowExtras(b: BuyNowLine): CartExtra[] {
  if (b.kind === "extra") return [b.extra];
  if (b.kind === "item") return b.addOns ?? EMPTY_EXTRAS;
  return EMPTY_EXTRAS;
}

/** «Захиалах» мөрийн бэлгийн боодлыг өөрчилнө; хоосон болбол талбарыг авна. */
function mapAddOns(
  b: BuyNowLine | null,
  fn: (addOns: CartExtra[]) => CartExtra[],
): BuyNowLine | null {
  if (b?.kind !== "item" || !b.addOns) return b;
  const next = fn(b.addOns).filter((e) => e.qty > 0);
  return {
    kind: "item",
    item: b.item,
    ...(next.length ? { addOns: next } : {}),
  };
}

/** Төлбөрийн хуудасны дүн — купон, хүргэлт, бэлэг бүгд эндээс тооцогдоно. */
export const selectCheckoutSubtotal = (s: CartState) =>
  selectCheckoutItems(s).reduce((sum, i) => sum + i.unitPrice * i.qty, 0) +
  selectCheckoutCollections(s).reduce(
    (sum, c) => sum + c.unitPrice * c.qty,
    0,
  ) +
  selectCheckoutExtras(s).reduce((sum, e) => sum + e.unitPrice * e.qty, 0);

/**
 * Багцын **хямдралын өмнөх** үнэ — гишүүдийн ганцаарчилсан үнийн нийлбэр.
 * `unitPrice` нь хямдруулсан дүн тул хоёрын зөрүү нь тухайн багц хэдэн төгрөг
 * хэмнэж байгааг харуулна; тойм дээр «үндсэн үнэ → хямдрал → төлөх дүн» гэсэн
 * гурван мөр зөвхөн ийм эх дүнтэй байж утга учиртай болно.
 */
export const collectionBasePrice = (c: CartCollection) =>
  c.members.reduce((sum, m) => sum + m.price, 0);

/** Төлбөрийн хуудасны хямдралгүй дүн (багц бүр задарсан үнээрээ). */
/**
 * Багцын «хямдралын өмнөх» дүн — задаргааны `gross_subtotal`-тай ижил (0201):
 * гишүүдийн үндсэн нийлбэр − event-ийн хэмнэлт. Event үйлчилж буй багцад
 * gross − subtotal = 0 → зөвхөн «<Event нэр>» мөр; event-гүй бол «Багцын хямдрал».
 */
export const collectionGrossPrice = (c: CartCollection) =>
  collectionBasePrice(c) - (c.saleAmount ?? 0);

export const selectCheckoutGross = (s: CartState) =>
  selectCheckoutItems(s).reduce((sum, i) => sum + i.unitPrice * i.qty, 0) +
  selectCheckoutCollections(s).reduce(
    (sum, c) => sum + collectionGrossPrice(c) * c.qty,
    0,
  ) +
  selectCheckoutExtras(s).reduce((sum, e) => sum + e.unitPrice * e.qty, 0);

/** True when at least one line is unchecked (for the «select all» box). */
export const selectHasExcluded = (s: CartState) =>
  s.excludedItems.length > 0 ||
  s.excludedCollections.length > 0 ||
  s.excludedExtras.length > 0;
