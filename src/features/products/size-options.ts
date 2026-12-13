import {
  SIZE_HINT_LARGEST,
  SIZE_HINT_TRIAL_BUNDLE,
  SIZE_HINTS,
  SPRAYS_PER_ML,
  type MlSize,
} from "@/lib/constants";
import type { Variant } from "@/lib/types";
import { salePct } from "./sale";

/**
 * Хэмжээ сонгогчийн нэг карт (task 15) — ус, бэлэн багц, quick-add бүгд энэ
 * хэлбэрт хөрвүүлээд `SizeSelector`-т өгнө. Карт дээр үнэ БАЙХГҮЙ: үнэ нь
 * дээрх үнийн хэсэгт (`SizePrice`) сонгосон хэмжээгээр л гарна.
 */
export interface SizeOption {
  /** Сонголтын түлхүүр — усанд variant id, багцад ml. */
  id: string;
  /** Нэг үнэртний ml — цацалтын тоо, доорх зөвлөмж үүгээр. */
  ml: number;
  /** Карт дээрх хэмжээ: «5ml», багцад «5ml ×4». */
  label: string;
  /**
   * Цацалтын тооны ОРОНД гарах төлөв. Нэг стандарт: зарагдахгүй бүх хэмжээ
   * (дууссан, сав түр байхгүй, админ хаасан) → «Дууссан». null бол
   * зарагдаж байна → `sprays`.
   */
  note: string | null;
  /**
   * Дарж сонгож болох уу. Зарагдахгүй хэмжээ ч СОНГОГДОНО (үнэ нь дээр
   * харагдана, захиалах / сагслах товч идэвхгүй). Зөвхөн үнэ нь
   * тодорхойгүй хэмжээ (үнэгүй хаасан хэмжээ, гишүүнд байхгүй багцын
   * хэмжээ) сонгогдохгүй.
   */
  selectable: boolean;
  /**
   * Админ гараар хаасан (барааны «Зарна» авсан, багцын 0220). Харагдах
   * байдал нь «Дууссан»-тай ижил; зөвхөн 1ml-ийн үнийн харьцуулалтаас
   * (`isCheapestPerMl`) хасахад хэрэглэнэ.
   */
  disabled?: boolean;
  /** Өнөөдөр худалдан авч болох уу. */
  buyable: boolean;
  /**
   * Энэ хэмжээний хямдралын хувь (0 = хямдралгүй) — карт дээрх «−15%»
   * тэмдэг (2.6). Үнийн хэсгийн хувьтай ижил эх үүсвэр.
   */
  salePct: number;
  /** «75 цацалт», багцад нийт (ml × гишүүдийн тоо): «5ml ×4» → «300 цацалт». */
  sprays: string;
  /** Багц эсэх (2ml-ийн зөвлөмжийн текст). */
  each: boolean;
  /** Одоогийн бодит үнэ (₮) — 1ml-ийн үнийн харьцуулалтад. */
  price: number;
  /** Нийт ml (усанд = `ml`, багцад `ml × гишүүдийн тоо`). */
  totalMl: number;
}

/**
 * Зарагдахгүй хэмжээ, барааны нэг стандарт текст — дууссан, сав түр
 * байхгүй, админ хаасан бүгд үүгээр (ус, багц, quick-add, checkout).
 */
export const SOLD_OUT_NOTE = "Дууссан";

/**
 * «75 цацалт» — ml-ээс (`SPRAYS_PER_ML`). Багцад нийт ml-ийг өгнө
 * (`ml × гишүүдийн тоо`) — «тус бүр» гэсэн нэмэлт мөр карт дээр хэт их зай
 * эзэлдэг байв.
 */
export function spraysText(ml: number): string {
  return `${ml * SPRAYS_PER_ML} цацалт`;
}

/**
 * Энэ хэмжээний 1ml-ийн үнэ (одоогийн бодит үнээр) бүх ЗАРАХ хэмжээнээс
 * (админы «Зарахгүй»-г тооцохгүй; нөөцөөс үл хамааран — хэмжээний шинж)
 * хамгийн бага (тэнцүүг оруулна) эсэх.
 */
export function isCheapestPerMl(
  options: readonly SizeOption[],
  target: SizeOption,
): boolean {
  if (!(target.price > 0 && target.totalMl > 0)) return false;
  // a/b ≤ c/d ⇔ a·d ≤ c·b — бутархай үүсгэхгүй.
  return options
    .filter((o) => o.selectable && !o.disabled && o.price > 0 && o.totalMl > 0)
    .every((o) => target.price * o.totalMl <= o.price * target.totalMl);
}

/** Зөвлөмжийн мөрийн icon-ийн төрөл — UI (`SizeHintRow`) icon-оо сонгоно. */
export type SizeHintKind = "trial" | "pocket" | "travel" | "value" | "largest";

const HINT_KIND: Record<MlSize, SizeHintKind> = {
  2: "trial",
  5: "pocket",
  10: "travel",
  20: "value",
};

/**
 * Сонгосон хэмжээний доорх нэг мөр (`SIZE_HINTS`). `{sprays}` нь картын
 * цацалтын тоотой ижил (багцад нийт). 20ml-ийн «хамгийн хямдаар» нь 1ml-ийн үнэ нь
 * үнэхээр хамгийн бага үед л; үгүй бол `SIZE_HINT_LARGEST`. Багцын 2ml —
 * `SIZE_HINT_TRIAL_BUNDLE`. Жагсаалтад байхгүй хэмжээ → null.
 */
export function sizeHint(
  options: readonly SizeOption[],
  selected: SizeOption | null | undefined,
): { text: string; kind: SizeHintKind } | null {
  if (!selected) return null;
  const ml = selected.ml as MlSize;
  const template =
    ml === 2 && selected.each ? SIZE_HINT_TRIAL_BUNDLE : SIZE_HINTS[ml];
  if (!template) return null;
  if (ml === 20 && !isCheapestPerMl(options, selected)) {
    return { text: SIZE_HINT_LARGEST, kind: "largest" };
  }
  // Багцад нийт (`totalMl` = ml × гишүүд); усанд totalMl = ml.
  const text = template.replace(
    "{sprays}",
    String(selected.totalMl * SPRAYS_PER_ML),
  );
  return { text, kind: HINT_KIND[ml] };
}

/**
 * Усны хэмжээнүүд → карт. Бүх хэмжээ харагдана — эгнээнд цоорхой гарахгүй.
 * Зарагдахгүй бүх хэмжээ (дууссан, сав түр байхгүй, админ хаасан) нэг
 * стандартаар «Дууссан»: сонгогдож, үнэ нь харагдана, товч идэвхгүй.
 * Үнэгүй хаасан хэмжээ л сонгогдохгүй (харуулах үнэ байхгүй).
 */
export function productSizeOptions(
  variants: readonly Pick<
    Variant,
    | "id"
    | "ml"
    | "price"
    | "basePrice"
    | "isActive"
    | "sellable"
    | "unavailableReason"
  >[],
): SizeOption[] {
  return variants.map((v) => ({
    id: v.id,
    ml: v.ml,
    label: `${v.ml}ml`,
    note: v.sellable ? null : SOLD_OUT_NOTE,
    selectable: v.isActive || v.price > 0,
    buyable: v.sellable,
    disabled: !v.isActive,
    salePct: v.isActive || v.price > 0 ? salePct(v.basePrice, v.price) : 0,
    sprays: spraysText(v.ml),
    each: false,
    price: v.price,
    totalMl: v.ml,
  }));
}

/**
 * Анхдагч сонголт: зарагдаж буй ХАМГИЙН ЭХНИЙ (жижиг) хэмжээ; нэг ч
 * зарагдахгүй бол сонгож болох эхнийх. Дууссан хэмжээг урьдчилж сонговол
 * хэрэглэгч идэвхгүй товчтой үлдэнэ.
 *
 * `preferMl`: каталогийн карт 2.5-ын дүрмээр өөр хэмжээний үнэ харуулж байвал
 * («5ml · 29,800₮») quick-add тэр хэмжээгээр нээгдэнэ — картын ба цонхны үнэ
 * зөрөхгүй. Тэр хэмжээ зарагдахгүй бол ердийн дүрэм.
 */
export function defaultSizeId(
  options: readonly SizeOption[],
  preferMl?: number | null,
): string {
  const preferred =
    preferMl != null
      ? options.find((o) => o.ml === preferMl && o.buyable)
      : undefined;
  return (
    (
      preferred ??
      options.find((o) => o.buyable) ??
      // Дууссан хэмжээ админы хаасанаас түрүүлнэ.
      options.find((o) => o.selectable && !o.disabled) ??
      options.find((o) => o.selectable)
    )?.id ?? ""
  );
}
