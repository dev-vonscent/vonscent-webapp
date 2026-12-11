import "server-only";

import * as Sentry from "@sentry/nextjs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isFeatureEnabled } from "@/lib/feature-flags";

export type SmsLogKind = "otp" | "coupon_expiry";

/** WeSend-ийн илгээх хариуны талбарууд (verify ба sms хоёулаа). */
export interface SmsLogSource {
  id?: string;
  credits?: number;
  parts?: number;
  rate_multiplier?: number;
  sandbox?: boolean;
}

/**
 * Манай кодын илгээсэн SMS-ийн зардлыг бичнэ (туг `sms_usage`, 0216) —
 * WeSend-ийн API нийт зарлага өгдөггүй тул самбарын тайлан эндээс.
 * Best-effort: алдаа нь илгээлтийн урсгалыг хэзээ ч унагахгүй.
 */
export async function logSms(
  admin: SupabaseClient,
  kind: SmsLogKind,
  src: SmsLogSource,
): Promise<void> {
  try {
    if (!(await isFeatureEnabled("sms_usage"))) return;
    const { error } = await admin.from("sms_log").insert({
      kind,
      wesend_id: src.id ?? null,
      credits:
        typeof src.credits === "number" && src.credits > 0
          ? Math.round(src.credits)
          : 0,
      parts: src.parts ?? null,
      rate_multiplier: src.rate_multiplier ?? null,
      sandbox: Boolean(src.sandbox),
    });
    if (error) throw new Error(`sms_log insert: ${error.message}`);
  } catch (err) {
    Sentry.captureException(err);
  }
}
