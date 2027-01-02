import { formatPrice } from "@/lib/format";

/**
 * Бүтэн үнэртний сангийн мөнгөн тооцоо (0243). SQL-ийн `fb_profit()`-тэй ижил
 * байх ёстой — дүн нь integer ₮, хувь нь basis point (15% = 1500).
 */

/** Ашиг = үндсэн мөнгө × хувь, ₮-өөр тоймлоно (0.5 → дээш). */
export function profitOf(principal: number, profitBp: number): number {
  return Math.floor((principal * profitBp + 5000) / 10000);
}

/** 1500 → "15", 1250 → "12.5" — маягт, хүснэгтэд. */
export function bpToPercent(bp: number): string {
  return String(bp / 100);
}

/** "12.5" → 1250. Бутархай 2 оронтой, 0–100 хооронд биш бол null. */
export function percentToBp(input: string): number | null {
  const s = input.trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/u.test(s)) return null;
  const bp = Math.round(Number(s) * 100);
  return bp >= 0 && bp <= 10000 ? bp : null;
}

/** "1,429,000" / "1 429 000" → 1429000; бүхэл биш бол null. */
export function parseMoney(input: string): number | null {
  const s = input.replace(/[\s,₮]/gu, "");
  if (!/^-?\d+$/u.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}

/** «7–10 хоног»; хоёулаа байхгүй бол null. */
export function leadDaysLabel(
  min: number | null,
  max: number | null,
): string | null {
  if (min == null && max == null) return null;
  if (min != null && max != null && min !== max) return `${min}–${max} хоног`;
  return `${min ?? max} хоног`;
}

/** «Оруулсан 1,200,000₮ · Авах 1,428,000₮» — зарагдахад олгох нийт дүн. */
export function payoutLabel(principal: number, profit: number): string {
  return `Оруулсан ${formatPrice(principal)} · Авах ${formatPrice(principal + profit)}`;
}
