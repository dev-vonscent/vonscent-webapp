import { NextResponse } from "next/server";
import { retryPendingGiftCardEmails } from "@/features/gift-cards/email";
import { cronGuard } from "@/lib/cron-auth";

/**
 * УБ 09:15, 09:30, 09:45 (`vercel.json`, 01:15–01:45 UTC) — товлосон
 * илгээлтийн өглөөний цонх. 09:00-ийн цагийн cron-д унасан картыг тэр
 * өглөөдөө дахин оролдоно (backoff-ийн дагуу); амжилттай илгээсэн картад
 * хүрэхгүй (`sent_at`-ийн эзэмшил). Баримт, сануулга нь цагийн cron-д.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = cronGuard(req);
  if (denied) return denied;
  const sent = await retryPendingGiftCardEmails();
  return NextResponse.json({ ok: true, sent });
}
