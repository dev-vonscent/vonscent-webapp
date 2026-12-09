/**
 * Гар утасны цэсний тайлбарт орох тохиргооны тоонууд (`getMenuPerks`,
 * features/content/api.ts). Client/server хоёулаа импортлох тул тусдаа файл.
 * 0 = урамшуулал байхгүй — тайлбар тоогүй хувилбараар гарна.
 */
export interface MenuPerks {
  /** Өөрөө угсарсан багцын хямдрал, % (`settings.collection.customDiscountPct`). */
  buildDiscountPct: number;
  /** Батлагдсан сэтгэгдлийн V point (`settings.loyalty.reviewPoints`). */
  reviewPoints: number;
}

/** «Өөрийн багцыг бүтээх» мөрийн тайлбар. */
export function buildHint(perks: MenuPerks | null): string {
  return perks?.buildDiscountPct
    ? `Хүссэн үнэртнээрээ багц үүсгэвэл ${perks.buildDiscountPct}% хямдралтай`
    : "Хүссэн үнэртнээрээ багцаа өөрөө угсар";
}

/** «Сэтгэгдэл бичих» мөрийн тайлбар. */
export function reviewHint(perks: MenuPerks | null): string {
  return perks?.reviewPoints
    ? `Туршсан сэтгэгдлээ бусадтай хуваалцаад +${perks.reviewPoints.toLocaleString("mn-MN")} оноо аваарай`
    : "Туршсан сэтгэгдлээ бусадтай хуваалцаарай";
}
