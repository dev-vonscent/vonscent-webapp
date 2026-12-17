import {
  GENDERS,
  SEASONS,
  SILLAGES,
  type Gender,
  type Season,
  type Sillage,
} from "@/lib/constants";

/**
 * Каталогт байхгүй бүтэн үнэртний брэнд, мэдээлэл, нот (0230) —
 * `extra_products.attrs.scent`-д snake_case-ээр. Каталогийн үнэртэнтэй
 * холбоотой бүтэн шил нь энийг ашиглахгүй (тэр үнэртний мэдээллээс).
 */
export interface ExtraScent {
  brand: string;
  /** `concentrations.code` (ж: «EDP»). */
  concentration: string;
  gender: Gender;
  sillage: Sillage;
  /** «8+ цаг» — хоосон бол дэлгүүрт мөр гарахгүй. */
  longevity: string;
  /** Метрээр («1-2») — хоосон бол мөр гарахгүй. */
  projection: string;
  originCountry: string;
  releaseYear: number | null;
  /** `scent_families.slug`. */
  scentFamilies: string[];
  seasons: Season[];
  notesTop: string[];
  notesHeart: string[];
  notesBase: string[];
}

type Json = Record<string, unknown>;

const str = (v: unknown) => (typeof v === "string" ? v : "");
const strs = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
const oneOf = <T extends string>(list: readonly T[], v: unknown, d: T): T =>
  list.includes(v as T) ? (v as T) : d;

/** attrs (эсвэл `extra_detail`-ийн `scent`) → төрөл; байхгүй бол null. */
export function scentFromJson(raw: unknown): ExtraScent | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const s = raw as Json;
  const year = Number(s.release_year);
  return {
    brand: str(s.brand),
    concentration: str(s.concentration),
    gender: oneOf(GENDERS, s.gender, "unisex"),
    sillage: oneOf(SILLAGES, s.sillage, "medium"),
    longevity: str(s.longevity),
    projection: str(s.projection),
    originCountry: str(s.origin_country),
    releaseYear: Number.isInteger(year) && year > 0 ? year : null,
    scentFamilies: strs(s.scent_families),
    seasons: strs(s.seasons).filter((x): x is Season =>
      SEASONS.includes(x as Season),
    ),
    notesTop: strs(s.notes_top),
    notesHeart: strs(s.notes_heart),
    notesBase: strs(s.notes_base),
  };
}

export function scentFromAttrs(attrs: unknown): ExtraScent | null {
  if (!attrs || typeof attrs !== "object") return null;
  return scentFromJson((attrs as Json).scent);
}

export function scentToJson(s: ExtraScent): Json {
  return {
    brand: s.brand.trim(),
    concentration: s.concentration.trim(),
    gender: s.gender,
    sillage: s.sillage,
    longevity: s.longevity.trim(),
    projection: s.projection.trim(),
    origin_country: s.originCountry.trim(),
    release_year: s.releaseYear,
    scent_families: s.scentFamilies,
    seasons: s.seasons,
    notes_top: s.notesTop,
    notes_heart: s.notesHeart,
    notes_base: s.notesBase,
  };
}

/** «Бергамот, Чинжүү» → ["Бергамот", "Чинжүү"]. */
export function splitNotes(value: string): string[] {
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
