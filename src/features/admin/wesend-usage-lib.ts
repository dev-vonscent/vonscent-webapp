import type { WeSendHoliday } from "@/lib/wesend";

export interface SmsUsageRow {
  kind: "otp" | "coupon_expiry" | "manual";
  messages: number;
  credits: number;
}

/** WeSend-ийн самбараас илгээсэн, админ гараар нэмсэн зардал (0217). */
export interface ManualSmsEntry {
  id: number;
  note: string;
  messages: number;
  credits: number;
  created_at: string;
}

/** «2026-12-11» → тухайн сарын эхлэл, УБ-ын цагаар (ISO). */
export function ubMonthStart(ubDay: string): string {
  return `${ubDay.slice(0, 7)}-01T00:00:00+08:00`;
}

/** Өнөөдөр эсвэл ойрын `withinDays` хоногт эхлэх (эсвэл үргэлжилж буй) ×N баяр. */
export function upcomingHoliday(
  holidays: WeSendHoliday[],
  ubDay: string,
  withinDays = 30,
): WeSendHoliday | null {
  const limit = new Date(`${ubDay}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + withinDays);
  const until = limit.toISOString().slice(0, 10);
  const due = holidays
    .filter((h) => h.rate_multiplier > 1 && h.ends_on >= ubDay && h.starts_on <= until)
    .sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  return due[0] ?? null;
}
