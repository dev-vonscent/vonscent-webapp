import { NextResponse, after } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { notifyAdmin } from "@/lib/notify/telegram";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  verifyWebhookSignature,
  type WeSendWebhookEvent,
} from "@/lib/wesend";

/**
 * WeSend webhook (туг `sms_otp`, docs/planning/sms-otp-wesend-plan.md §6).
 * Verify-ийн эвент WeSend-д байхгүй — зөвхөн кредитийн анхааруулга:
 * кредит дуусвал OTP зогсож бүх хэрэглэгч verify.mn fallback руу шилжинэ.
 *
 * - Гарын үсгийг raw body дээр parse хийхээс ӨМНӨ шалгана.
 * - WeSend 10 секундэд 2xx хүлээдэг тул мэдэгдлийг `after()`-т.
 * - Өгөгдөл бичихгүй (зөвхөн мэдэгдэл) — тиймээс туггүй үед ч хор хөнөөлгүй,
 *   гэхдээ secret тавигдаагүй бол бүрэн хаалттай (503).
 * - Давтан хүргэлт (retry) нь ижил мэдэгдэл — эвент ховор тул dedupe хийхгүй.
 */
export async function POST(req: Request) {
  const secret = process.env.WESEND_WEBHOOK_SECRET ?? "";
  if (!secret) {
    return NextResponse.json({ error: "NOT_CONFIGURED" }, { status: 503 });
  }

  const limited = await enforceRateLimit("wesendWebhook", req);
  if (limited) return limited;

  const raw = await req.text();
  if (
    !verifyWebhookSignature(raw, req.headers.get("wesend-signature"), secret)
  ) {
    return NextResponse.json({ error: "BAD_SIGNATURE" }, { status: 400 });
  }

  let event: WeSendWebhookEvent;
  try {
    event = JSON.parse(raw) as WeSendWebhookEvent;
  } catch {
    return NextResponse.json({ error: "INVALID" }, { status: 400 });
  }

  after(async () => {
    try {
      await handleEvent(event);
    } catch (err) {
      Sentry.captureException(err);
    }
  });
  return NextResponse.json({ ok: true });
}

/** 1 кредит = 1₮. */
const credits = (v: unknown) =>
  typeof v === "number" ? `${v.toLocaleString("en-US")} кредит` : "? кредит";

async function handleEvent(event: WeSendWebhookEvent) {
  const d = event.data ?? {};
  let message: string | null = null;
  switch (event.type) {
    case "balance.low":
      message =
        `WeSend-ийн кредит багасаж байна: үлдэгдэл ${credits(d.balance)}. ` +
        `Дуусвал SMS код зогсож, хэрэглэгчид өөрсдөө SMS илгээх (verify.mn) аргаар бүртгүүлнэ. Кредит цэнэглэнэ үү.`;
      break;
    case "balance.empty":
      message =
        `WeSend-ийн кредит ДУУСЛАА — SMS код илгээгдэхгүй байна. ` +
        `Хэрэглэгчид verify.mn-ээр үргэлжилж байна. Яаралтай цэнэглэнэ үү.`;
      Sentry.captureMessage("WeSend balance empty — OTP falling back", "error");
      break;
    case "credits.expiring":
      message =
        `WeSend-ийн ${credits(d.credits)} ` +
        `${typeof d.expiresAt === "string" ? d.expiresAt.slice(0, 10) : ""}-нд хүчингүй болно.`;
      break;
    default:
      // webhook.test, domain.* — бидэнд хамаагүй.
      return;
  }

  // Админы хонх — удаан эдэлгээтэй суваг; Telegram нь best-effort.
  const admin = createAdminClient();
  if (admin) {
    await admin
      .from("admin_notifications")
      .insert({ kind: `wesend_${event.type.replace(".", "_")}`, message });
  }
  await notifyAdmin(`📱 <b>WeSend</b>\n${message}`);
}
