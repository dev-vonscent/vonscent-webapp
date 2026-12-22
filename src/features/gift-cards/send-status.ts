import type { GiftCardRow } from "@/db/types";

/**
 * Хүлээн авагчийн имэйлийн төлөв — төлбөрийн амжилтын хуудсанд. Зөвхөн
 * сангийн баганаас (`email.ts`-ийн `sendToRecipient` хэрхэн бичдэгээр)
 * найдвартай ялгагдах үед л тодорхой төлөв; бусад үед `unknown` (таамаглахгүй).
 *
 * `sendToRecipient`: илгээхээс ӨМНӨ `sent_at = now` (эзэмшил) → амжилт бол
 * `send_count + 1`, `last_send_error = null`; бүтэлгүйтвэл `sent_at = null`,
 * `send_count + 1`, `last_send_error = 'SEND_FAILED'`. Cron
 * (`retryPendingGiftCardEmails`) нь `active`, `sent_at` null,
 * `send_count < MAX_AUTO_SENDS`, `send_at` өнгөрсөн картыг дахин оролдоно.
 *
 * «Илгээсэн» = манай имэйл үйлчилгээ хүлээж авсан. Хүлээн авагчийн inbox-д
 * хүрснийг бид мэдэхгүй — «Хүрсэн» гэж хэзээ ч бүү бич.
 */
export type GiftSendStatus =
  /** Анхны илгээлт эхэлсэн (`sent_at` эзэмшсэн, дуусаагүй). */
  | { kind: "sending" }
  | { kind: "sent"; at: string }
  | { kind: "scheduled"; at: string }
  /** Бүтэлгүйтсэн, cron автоматаар дахин оролдоно. */
  | { kind: "retrying" }
  /** Автомат оролдлого дууссан — хэрэглэгч хаягаа шалгаж дахин илгээнэ. */
  | { kind: "failed" }
  /** Өгөгдлөөр найдвартай ялгах боломжгүй. */
  | { kind: "unknown" };

export type GiftSendFields = Pick<
  GiftCardRow,
  | "recipient_email"
  | "send_at"
  | "sent_at"
  | "status"
  | "send_count"
  | "last_send_error"
>;

export function giftSendStatus(
  card: GiftSendFields,
  maxAutoSends: number,
  now: number,
): GiftSendStatus {
  if (!card.recipient_email) return { kind: "unknown" };
  if (card.status !== "active" && card.status !== "redeemed") {
    return { kind: "unknown" };
  }

  if (card.sent_at) {
    // Амжилт л `send_count`-ийг нэмж, алдааг цэвэрлэдэг.
    if (card.send_count > 0 && !card.last_send_error) {
      return { kind: "sent", at: card.sent_at };
    }
    // Анхны оролдлогын эзэмшил — илгээлт ЭХЭЛСЭН нь баталгаатай. 15 минутаас
    // хуучин эзэмшил = function тасарсан (cron суллана) — баттай биш.
    if (card.send_count === 0) {
      return now - Date.parse(card.sent_at) < STALE_CLAIM_MS
        ? { kind: "sending" }
        : { kind: "unknown" };
    }
    // Өмнө алдаатай + эзэмшилтэй: дахин оролдлого явж байгаа эсвэл гараар
    // илгээхэд алдсан — хоёрыг ялгах өгөгдөл байхгүй.
    return { kind: "unknown" };
  }

  if (card.status !== "active") return { kind: "unknown" };
  if (card.send_at && Date.parse(card.send_at) > now && card.send_count === 0) {
    return { kind: "scheduled", at: card.send_at };
  }
  if (card.send_count >= maxAutoSends) return { kind: "failed" };
  if (card.send_count > 0) return { kind: "retrying" };
  // `send_count` 0, хугацаа нь болсон ч хараахан оролдоогүй — илгээлт
  // эхэлсэн эсвэл дараалалд орсон гэх баталгаа биш (2026-12-21). Саармаг.
  return { kind: "unknown" };
}

/** `email.ts`-ийн cron-ийн суллах хугацаатай ижил (15 мин). */
const STALE_CLAIM_MS = 15 * 60e3;

/** «sara@gmail.com» → «s***@gmail.com». Буруу хэлбэртэй бол бүтнээр нь нууна. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "***";
  return `${email[0]}***${email.slice(at)}`;
}

/** «12 сарын 22, 09:00» — Улаанбаатарын цагаар. */
export function formatScheduled(iso: string): string {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ulaanbaatar",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${Number(get("month"))} сарын ${Number(get("day"))}, ${get("hour")}:${get("minute")}`;
}

/**
 * «12 сарын 23-ны 09:00» (Улаанбаатарын цагаар) — профайлын картын товлосон
 * илгээлт. Өдрийн тоонд илгээх тийн нөхцөл: 1, 4, 9-өөр төгссөн бол «-ний»
 * (нэгний, дөрвийн, есний), бусад нь «-ны».
 */
export function formatScheduledLong(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ulaanbaatar",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const day = Number(get("day"));
  const suffix = [1, 4, 9].includes(day % 10) ? "ний" : "ны";
  return `${Number(get("month"))} сарын ${day}-${suffix} ${get("hour")}:${get("minute")}`;
}
