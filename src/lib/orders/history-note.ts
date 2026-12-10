import type { OrderStatus } from "@/lib/constants";

/**
 * `order_status_history.note`-ийг хэрэглэгчид харуулах хэлбэрт оруулна.
 *
 * Тэмдэглэлд дотоод мэдээлэл холилддог: cron-ийн цаг («Автоматаар …
 * (11:00)»), төлбөрийн суваг («(mock)», «(гараар тэмдэглэсэн)»), админы
 * чөлөөт тайлбар, хүргэх өдөр шилжсэн тухай г.м. Тиймээс whitelist:
 * зөвхөн доорх мэдэгдэж буй утгыг харуулж, бусдыг нь нууна (null).
 */
export function customerHistoryNote(
  status: OrderStatus,
  note: string | null,
): string | null {
  if (status === "shipping") return "Хүргэлтэд гарсан";
  if (!note) return null;
  const text = note.trim();
  if (text.startsWith("Захиалга үүсгэгдсэн")) return "Захиалга үүсгэгдсэн";
  if (text.startsWith("Төлбөр төлөгдсөн")) return "Төлбөр төлөгдсөн";
  if (text.startsWith("Төлбөр буцаагдсан")) return "Төлбөр буцаагдсан";
  if (text === "Хэрэглэгч цуцалсан") return "Та цуцалсан";
  return null;
}
