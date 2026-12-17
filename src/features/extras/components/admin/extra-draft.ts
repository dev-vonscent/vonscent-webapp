import { ubToday } from "@/lib/time";
import type { ExtraSaveInput } from "@/lib/validators/extras";
import type { AdminExtra, ExtraMode } from "../../types";
import { NORMAL_CONDITION, type BottleCondition } from "../../lib/condition";
import { bottleKind } from "../../lib/bottle-kind";
import { splitNotes, type ExtraScent } from "../../lib/scent";
import { DEFAULT_CONCENTRATION } from "@/lib/constants";

/**
 * Маягтын төлөв. Тоон талбарууд мөр (string) — хоосон талбарыг «0» гэж
 * чимээгүй солихгүй, «Үнэ оруулна уу» гэж хэлэхийн тулд.
 */
export interface DraftVariant {
  /** React-ийн түлхүүр — шинэ мөрөнд id байхгүй. */
  key: string;
  id?: string;
  label: string;
  price: string;
  isActive: boolean;
  sort: number;
  /** Гоёмсог бэлгийн сав — чөлөөт хэмжээ/тохирох тайлбар. */
  sizeNote: string;
  imageUrl: string;
  /**
   * Шинэ мөрийн «Эхний нөөц» (0158) — хадгалахад хамт худалдан авалт болно.
   * Ширхэг хоосон бол нөөцгүй үүснэ.
   */
  initialQty?: string;
  initialUnitCost?: string;
  initialPurchasedOn?: string;
  /** Грамын сав. */
  vialId?: string;
}

export interface DraftLeftover {
  productId: string;
  productName: string;
  productBrand: string;
  productImage: string | null;
  productAvailableMl: number;
  remainingMl: string;
  fullMl: string;
}

/** Бүтэн үнэртэн: каталогийн үнэртэн эсвэл өөрөө бичсэн (0230). */
export type SealedSource = "catalog" | "custom";

/** `ExtraScent`-ийн маягтын хэлбэр — нот, он мөрөөр. */
export interface ScentDraft
  extends Omit<
    ExtraScent,
    "releaseYear" | "notesTop" | "notesHeart" | "notesBase"
  > {
  releaseYear: string;
  notesTop: string;
  notesHeart: string;
  notesBase: string;
}

export function emptyScentDraft(): ScentDraft {
  return {
    brand: "",
    concentration: DEFAULT_CONCENTRATION,
    gender: "unisex",
    sillage: "medium",
    longevity: "",
    projection: "",
    originCountry: "",
    releaseYear: "",
    scentFamilies: [],
    seasons: [],
    notesTop: "",
    notesHeart: "",
    notesBase: "",
  };
}

function scentDraftOf(s: ExtraScent | null): ScentDraft {
  if (!s) return emptyScentDraft();
  return {
    ...s,
    releaseYear: s.releaseYear != null ? String(s.releaseYear) : "",
    notesTop: s.notesTop.join(", "),
    notesHeart: s.notesHeart.join(", "),
    notesBase: s.notesBase.join(", "),
  };
}

export interface ExtraDraft {
  mode: ExtraMode;
  /** Зөвхөн бүтэн үнэртэнд; бусад нь null. */
  source: SealedSource | null;
  /** Каталогт байхгүй бүтэн үнэртний брэнд, мэдээлэл, нот. */
  scent: ScentDraft | null;
  name: string;
  description: string;
  images: string[];
  sort: number;
  /** Хоосон/бүтэн шилний бүтэн хэмжээ (ml). */
  bottleMl: string;
  /** Хоосон/бүтэн шилний эх үнэртэн (0159) — заавал биш. */
  perfume: { id: string; name: string; brand: string } | null;
  /** Хоосон шилний нөхцөл (0227) — таггүй, сэвтэй, хайрцагтай. */
  condition: BottleCondition;
  variants: DraftVariant[];
  leftover: DraftLeftover | null;
  /** Үлдэгдэлтэй шилний ганц үнэ. */
  leftoverPrice: string;
  leftoverVariantId?: string;
}

let seq = 0;
export function newKey() {
  seq += 1;
  return `new-${seq}`;
}

export function emptyDraft(
  mode: ExtraMode,
  source: SealedSource | null = null,
): ExtraDraft {
  return {
    mode,
    source,
    scent: source === "custom" ? emptyScentDraft() : null,
    name: "",
    description: "",
    images: [],
    sort: 0,
    bottleMl: "",
    perfume: null,
    condition: NORMAL_CONDITION,
    variants:
      mode === "local_quantity"
        ? [
            {
              key: newKey(),
              label: "",
              price: "",
              isActive: true,
              sort: 0,
              sizeNote: "",
              imageUrl: "",
            },
          ]
        : [],
    leftover: null,
    leftoverPrice: "",
  };
}

export function draftOf(extra: AdminExtra): ExtraDraft {
  const leftoverVariant =
    extra.mode === "leftover_liquid" ? extra.variants[0] : undefined;
  // Холбоосгүй хуучин бүтэн шил ч «каталогт байхгүй» — брэндээ бөглөнө.
  const source: SealedSource | null =
    bottleKind(extra.categorySlug, extra.mode) === "sealed"
      ? extra.perfume
        ? "catalog"
        : "custom"
      : null;
  return {
    mode: extra.mode,
    source,
    scent: source === "custom" ? scentDraftOf(extra.scent) : null,
    name: extra.name,
    description: extra.description,
    images: extra.images,
    sort: extra.sort,
    bottleMl: extra.bottleMl != null ? String(extra.bottleMl) : "",
    perfume: extra.perfume,
    condition: extra.condition ?? NORMAL_CONDITION,
    variants:
      extra.mode === "leftover_liquid"
        ? []
        : extra.variants.map((v) => ({
            key: v.id,
            id: v.id,
            label: v.label,
            price: String(v.price),
            isActive: v.isActive,
            sort: v.sort,
            sizeNote: v.sizeNote ?? "",
            imageUrl: v.imageUrl ?? "",
            vialId: v.vialId ?? undefined,
          })),
    leftover: extra.leftover
      ? {
          productId: extra.leftover.productId,
          productName: extra.leftover.productName,
          productBrand: extra.leftover.productBrand,
          productImage: extra.leftover.productImage,
          productAvailableMl: extra.leftover.productAvailableMl,
          remainingMl: String(extra.leftover.remainingMl),
          fullMl: String(extra.leftover.fullMl),
        }
      : null,
    leftoverPrice: leftoverVariant ? String(leftoverVariant.price) : "",
    leftoverVariantId: leftoverVariant?.id,
  };
}

/**
 * Зарагдсан үлдэгдэлтэй шилийг «Дахин нийтлэх» (plan §18.4): нэр, зураг,
 * тайлбар, эх үнэртнийг хуулна; үлдсэн ml, үнийг админ шинээр бичнэ. Шинэ
 * бараа болж үүснэ — хуучных нь борлуулалтын түүхтэйгээ архивлагдана.
 */
export function relistDraft(sold: AdminExtra): ExtraDraft {
  const d = draftOf(sold);
  return {
    ...d,
    leftover: d.leftover ? { ...d.leftover, remainingMl: "" } : null,
    leftoverPrice: "",
    leftoverVariantId: undefined,
  };
}

/** Хоосон мөрийг NaN болгоно — Zod «Үнэ оруулна уу» гэнэ. */
function num(v: string | number): number {
  if (typeof v === "number") return v;
  const t = v.replace(/[\s,]/g, "");
  return t === "" ? Number.NaN : Number(t);
}

/**
 * Маягт → API-ийн хэлбэр (`extraSaveSchema`). Шалгалтыг Zod хийнэ.
 * `bottle` — хоосон/бүтэн шил: хувилбар нэргүй (batch code хасагдсан, 0227),
 * ганц хувилбартай бол хуучин нэрийг (batch code) хоосолно.
 */
export function toSavePayload(
  d: ExtraDraft,
  { bottle = false }: { bottle?: boolean } = {},
): ExtraSaveInput {
  const clearLabel = bottle && d.variants.length === 1;
  const base = {
    name: d.name,
    description: d.description,
    images: d.images,
    sort: d.sort,
  };
  switch (d.mode) {
    case "local_quantity":
      return {
        mode: "local_quantity",
        ...base,
        bottleMl: d.bottleMl.trim() ? num(d.bottleMl) : null,
        productId: d.source === "custom" ? null : (d.perfume?.id ?? null),
        scent: d.source === "custom" && d.scent ? toScent(d.scent) : null,
        condition: d.condition,
        variants: d.variants.map((v, i) => ({
          id: v.id,
          label: clearLabel ? "" : v.label,
          price: num(v.price),
          isActive: v.isActive,
          sort: i,
          sizeNote: v.sizeNote.trim(),
          imageUrl: v.imageUrl,
          initialPurchase:
            !v.id && v.initialQty?.trim()
              ? {
                  qty: num(v.initialQty),
                  unitCost: num(v.initialUnitCost ?? ""),
                  purchasedOn: v.initialPurchasedOn || ubToday(),
                }
              : undefined,
        })),
      };
    case "shared_vial":
      return {
        mode: "shared_vial",
        ...base,
        variants: d.variants.map((v, i) => ({
          id: v.id,
          vialId: v.vialId ?? "",
          price: num(v.price),
          isActive: v.isActive,
          sort: i,
          imageUrl: v.imageUrl,
        })),
      };
    case "leftover_liquid":
      return {
        mode: "leftover_liquid",
        ...base,
        productId: d.leftover?.productId ?? "",
        remainingMl: num(d.leftover?.remainingMl ?? ""),
        fullMl: num(d.leftover?.fullMl ?? ""),
        variantId: d.leftoverVariantId,
        price: num(d.leftoverPrice),
      };
  }
}

function toScent(d: ScentDraft): ExtraScent {
  return {
    ...d,
    releaseYear: d.releaseYear.trim() ? num(d.releaseYear) : null,
    notesTop: splitNotes(d.notesTop),
    notesHeart: splitNotes(d.notesHeart),
    notesBase: splitNotes(d.notesBase),
  };
}
