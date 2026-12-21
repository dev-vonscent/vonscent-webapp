import { NextResponse } from "next/server";
import { cronGuard } from "@/lib/cron-auth";
import {
  retryBuyerReceipts,
  retryPendingGiftCardEmails,
  sendGiftCardReminders,
} from "@/features/gift-cards/email";

/**
 * Бэлгийн картын имэйлийн хуваарь (gift-cards-plan §6.4) — `vercel.json`:
 *
 *   - энэ route ЦАГ ТУТАМ (`0 * * * *`): товлосон илгээлт (УБ 09:00 = 01:00
 *     UTC-ийн цохилт), бүтэлгүйтсэн илгээлтийн дахин оролдлого (backoff —
 *     `RETRY_BACKOFF_MIN`), худалдан авагчийн баримт, сануулга (УБ 09–20);
 *   - `./morning` УБ 09:15, 09:30, 09:45-д зөвхөн товлосон/дахин илгээлт —
 *     09:00-д унасан картыг тэр өглөөдөө дахин оролдоно.
 *
 * «Шууд илгээх» нь cron хүлээхгүй: төлбөр баталгаажмагц (`confirm-order.ts`
 * → `deliverGiftCardOrder`). Хугацаа дуусгах нь pg_cron (`expire_gift_cards`).
 *
 * `gift_cards` туг энд шалгахгүй (0237): туг зөвхөн шинэ худалдан авалтыг
 * хаана — өмнө төлсөн картын товлосон имэйл, сануулга үргэлжилнэ. Туг
 * хаалттай үед шинэ карт үүсэхгүй тул энд ажил ч нэмэгдэхгүй.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = cronGuard(req);
  if (denied) return denied;
  // Эрэмбэ: хүлээн авагчийн бэлэг → худалдан авагчийн баримт → сануулга
  // (өдрийн имэйлийн хязгаарт хүрвэл чухал нь түрүүлж явна).
  const sent = await retryPendingGiftCardEmails();
  const receipts = await retryBuyerReceipts();
  const reminded = await sendGiftCardReminders();
  return NextResponse.json({ ok: true, sent, receipts, reminded });
}
