import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { cronGuard } from "@/lib/cron-auth";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { createAdminClient } from "@/lib/supabase/admin";
import { callRpc } from "@/lib/supabase/rpc";
import { ubToday } from "@/lib/time";
import { COUPON_EXPIRY_SMS_BATCH } from "@/lib/constants";
import { couponExpirySmsText } from "@/lib/coupon-expiry-sms";
import { logSms } from "@/lib/sms-log";
import {
  isWeSendConfigured,
  maskPhone,
  sendSms,
  WeSendError,
} from "@/lib/wesend";

/**
 * Купон дуусах сануулгын SMS (туг `sms_coupon_expiry`, 0215) — өдөр бүр УБ
 * 11:00 (vercel.json `0 3 * * *`), апп доторх сануулгаас (0174, 10:00) цагийн
 * дараа. Купонуудыг RPC атомаар «авч» тэмдэглэнэ; илгээж чадаагүйг буцааж
 * суллана — маргааш дахин оролдоно (3 хоногийн цонх дотор).
 *
 * Кредит дууссан / илгээлт зогссон бол үлдсэнийг илгээхгүй, бүгдийг суллана.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

interface DueRow {
  user_id: string;
  phone: string;
  coupon_ids: string[];
  n: number;
  type: "percent" | "fixed";
  value: number;
  ends_at: string;
}

/** Үргэлжлүүлэх утгагүй — бусад хэрэглэгчид ч мөн адил унана. */
const FATAL = new Set([
  "insufficient_credits",
  "subscription_required",
  "sending_paused",
  "invalid_api_key",
  "not_configured",
]);

export async function GET(req: Request) {
  const denied = cronGuard(req);
  if (denied) return denied;

  if (!(await isFeatureEnabled("sms_coupon_expiry"))) {
    return NextResponse.json({ ok: true, skipped: "FEATURE_DISABLED" });
  }
  if (!isWeSendConfigured()) {
    return NextResponse.json({ ok: true, skipped: "WESEND_NOT_CONFIGURED" });
  }
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "NO_DB" }, { status: 500 });

  const { data, error } = await callRpc<DueRow[]>(
    admin,
    "claim_coupon_expiry_sms",
    { p_limit: COUPON_EXPIRY_SMS_BATCH },
  );
  if (error) {
    Sentry.captureException(new Error(`claim_coupon_expiry_sms: ${error.message}`));
    return NextResponse.json({ error: "CLAIM_FAILED" }, { status: 500 });
  }
  const rows = data ?? [];
  const day = ubToday();

  let sent = 0;
  let failed = 0;
  let stopped: string | null = null;
  const release: string[] = [];

  for (const row of rows) {
    if (stopped) {
      release.push(...row.coupon_ids);
      continue;
    }
    try {
      const sms = await sendSms(
        {
          to: row.phone,
          text: couponExpirySmsText({
            n: row.n,
            type: row.type,
            value: row.value,
            endsAt: row.ends_at,
          }),
        },
        `coupon-expiry:${row.user_id}:${day}`,
      );
      sent += 1;
      await logSms(admin, "coupon_expiry", sms);
    } catch (err) {
      failed += 1;
      release.push(...row.coupon_ids);
      const code = err instanceof WeSendError ? err.code : "unknown";
      if (FATAL.has(code)) stopped = code;
      Sentry.captureException(err, {
        tags: { wesend: "coupon_expiry_sms", code },
        extra: { phone: maskPhone(row.phone) },
      });
    }
  }

  if (release.length > 0) {
    const { error: relError } = await callRpc(admin, "release_coupon_expiry_sms", {
      p_ids: release,
    });
    if (relError) {
      Sentry.captureException(
        new Error(`release_coupon_expiry_sms: ${relError.message}`),
      );
    }
  }

  return NextResponse.json({ ok: true, due: rows.length, sent, failed, stopped });
}
