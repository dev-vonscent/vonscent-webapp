import type { Gender, ScentFamily, Season, TagKind } from "@/db/types";
import type { ProductImage } from "@/lib/types";

/** A perfume in a collection. The ml is chosen bundle-wide, so a member carries
 * its price + stock for every size the shop sells. */
export interface CollectionMember {
  productId: string;
  slug: string;
  name: string;
  brand: string;
  image: ProductImage | null;
  /** Каталогийн «Үнэрийн төрөл», «Улирал» шүүлтүүр багцад гишүүдээр нь хүрнэ. */
  scentFamilies: ScentFamily[];
  seasons: Season[];
  /**
   * price + availability keyed by ml (2/5/10/20). `inStock` нь «энэ хэмжээг
   * ӨНӨӨДӨР авч болох уу»: эх савны үлдэгдэл БА хоосон савны түгжээ (0095)
   * хоёуланг агуулна.
   */
  variantByMl: Record<
    number,
    {
      variantId: string;
      /** Бодитоор төлөх (хямдарсан) үнэ — угсарсан (custom) багц үүгээр. */
      price: number;
      /**
       * Үндсэн үнэ (хямдралгүй). Бэлэн багц ҮҮГЭЭР бодогдоно — барааны
       * хямдрал (гар, арга хэмжээ) нөлөөлөхгүй (Тайлан11.11.pptx сл.2,
       * docs/campaigns/plan.md §5.3). Байхгүй бол `price`.
       */
      basePrice?: number;
      inStock: boolean;
    }
  >;
}

/** Bundle price at one ml — the sum of member prices, discounted and rounded. */
export interface CollectionPriceAtMl {
  ml: number;
  /** Σ member prices at this ml (pre-discount). */
  memberSum: number;
  /** Эцсийн үнэ: тогтмол үнэ, эсвэл нийлбэрээс хувь хассан дүн. */
  price: number;
  /**
   * Бодит хэмнэлтийн хувь (`memberSum` → `price`, 100₮-т тэгшлэсний дараах).
   * Нэг ТОДОРХОЙ хэмжээг
   * харуулах газарт (сагс, дэлгэрэнгүй хуудас) үүнийг ашигла.
   */
  discountPct: number;
  /**
   * Зар сурталчилгааны (badge) хувь: admin-ий амласан ХУВЬ өөрөө
   * (`discountForMl`-ийн үр дүн), ₮-т 100-д тэгшлэхээс гарах ойролцоо
   * зөрүүг жинхэнэ ялгаа мэт үзүүлэхгүйн тулд.
   *
   * Хэд хэдэн хэмжээг НЭГ дор харьцуулах газарт (`discountRange`) үүнийг
   * ашигла — эс бөгөөс 100₮-т тэгшлэхэд гарах 1пп-ийн зөрүү бодит ялгаа мэт
   * badge дээр «-4-5%» гэж харагдана (0051-ийн дараа гарсан алдаа).
   */
  nominalDiscountPct: number;
  /** memberSum − price. */
  saved: number;
  /**
   * LIVE арга хэмжээний хэмнэлт (16.7, 0201): event үйлчилж байвал `saved`
   * бүхэлдээ — задаргаанд ганц «<Event нэр>» мөр, «Багцын хямдрал» гарахгүй.
   * Event-гүй / үйлчлэхгүй / туг хаалттай бол байхгүй.
   */
  eventSaving?: number;
  /** Every member has an active, in-stock variant at this ml. */
  available: boolean;
  /**
   * Админ энэ хэмжээг гараар хаасан (`collections.disabled_mls`, 0220) —
   * үлдэгдэлтэй ч зарагдахгүй, «Зарахгүй» гэж харагдана.
   */
  disabled?: boolean;
}

/** Багцын LIVE арга хэмжээ (16.7, 0190 `live_event_collection_discounts`). */
export interface CollectionEvent {
  slug: string;
  /** Хэрэглэгчид харагдах нэр — задаргааны мөр. */
  name: string;
  /** ml → event-ийн хувь (суурь хувийг орлоно, greatest). */
  pcts: Record<number, number>;
  /**
   * Арга хэмжээ дуусах мөч (ISO, exclusive) — картын тоолуур (task 2.2).
   * Туг `sale_display` хаалттай бол server өгөхгүй.
   */
  endsAt?: string;
}

/** A base or saved-custom collection resolved with live member data. */
export interface Collection {
  id: string;
  slug: string;
  type: "base" | "custom";
  name: string;
  gender: Gender;
  /** «Дэлгэрэнгүй тайлбар» accordion. */
  description: string;
  /** «Хэрэглэх нөхцөл» accordion (0106) — хоосон бол хэсэг харагдахгүй. */
  usageDescription: string;
  /** Үнэлгээний нийлбэр (0107) — `reviews` trigger-ээр шинэчлэгдэнэ. */
  ratingAvg: number;
  ratingCount: number;
  /** Default %, applied to any size without its own override. */
  discountPct: number;
  /** Per-size overrides, keyed by ml (0051). Empty when the default rules all. */
  mlDiscounts: Record<number, number>;
  /** Span of the discounts actually on offer — «5-10%» on a card. */
  discountRange: { min: number; max: number };
  /** Customer-facing badges, shared with products. */
  tags: TagKind[];
  /** Cover image (collection.image_url, or the first member's image). */
  image: string | null;
  /**
   * Админы сонгосон савны зураг (0123) — хуудсанд cover-ийн дараа, бүтнээр
   * (`contain`). Сонгоогүй бол null.
   */
  bottleImage: string | null;
  isActive: boolean;
  isFeatured: boolean;
  members: CollectionMember[];
  /** Price per sellable ml, ascending. */
  prices: CollectionPriceAtMl[];
  /** ml sizes where the whole bundle is buyable. */
  availableMls: number[];
  /** Cheapest buyable bundle price (0 when nothing is available). */
  startingPrice: number;
  /** True once no ml is fully in stock / any member is inactive. */
  soldOut: boolean;
  createdAt: string;
  /**
   * LIVE арга хэмжээ, аль нэг хэмжээнд хэмнэлт өгч байвал (16.7) — каталогийн
   * `?event=`, badge. Туг хаалттай / event-гүй бол null эсвэл байхгүй.
   */
  event?: CollectionEvent | null;
}

/**
 * Card / rail-д очих багц — тайлбаргүй. Card, хурдан нэмэх цонх, сагсны мөр
 * тайлбарыг уншдаггүй, харин client component руу дамжих бүх prop RSC-д
 * (`.rsc` + HTML дотор inline) хоёр удаа бичигддэг: багц бүрийн ~1 KB
 * тайлбар нүүрний ISR бичилт бүрийг томруулж байсан. Төрлөөр хасаж байгаа
 * нь card дараа нь тайлбар уншвал compile алдаа өгөхийн тулд.
 */
export type CollectionCardData = Omit<
  Collection,
  "description" | "usageDescription"
>;

/** A product offered in the custom-bundle builder, with price/stock per ml.
 * Carries the catalog filter/sort fields so the builder can reuse the catalog
 * filters (brand, gender, family, season, tags, price). */
export interface BuilderProduct {
  productId: string;
  slug: string;
  name: string;
  brand: string;
  gender: Gender;
  image: ProductImage | null;
  soldOut: boolean;
  availableMl: number;
  variantByMl: Record<
    number,
    {
      variantId: string;
      /** Бодитоор төлөх үнэ (хямдралтай бол хямдарсан). */
      price: number;
      /** Үндсэн үнэ — `price`-аас их бол тэр хэмжээ хямдралтай (0168).
       * 0168-аас өмнөх сан дээр байхгүй. */
      basePrice?: number;
      inStock: boolean;
    }
  >;
  scentFamilies: ScentFamily[];
  seasons: Season[];
  tags: TagKind[];
  startingPrice: number;
  createdAt: string;
  ratingCount: number;
}

/** Admin-tunable collection settings (settings.collection). */
export interface CollectionSettings {
  customEnabled: boolean;
  minItems: number;
  maxItems: number | null;
  customDiscountPct: number;
  baseDefaultDiscountPct: number;
  roundTo: number;
}

export const DEFAULT_COLLECTION_SETTINGS: CollectionSettings = {
  customEnabled: true,
  minItems: 4,
  maxItems: null,
  customDiscountPct: 5,
  baseDefaultDiscountPct: 5,
  roundTo: 100,
};
