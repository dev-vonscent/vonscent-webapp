import "server-only";

import * as Sentry from "@sentry/nextjs";
import { SMS_OTP } from "@/lib/constants";
import { createAdminClient } from "@/lib/supabase/admin";
import { logSms } from "@/lib/sms-log";
import {
  WeSendError,
  attemptsRemaining,
  checkVerify,
  createVerify,
  getVerify,
  isWeSendConfigured,
  maskPhone,
} from "@/lib/wesend";

/**
 * SMS OTP (туг `sms_otp`, 0205): WeSend-ээр код илгээж, шалгаад
 * `verify_mn_sessions`-д VERIFIED мөр болгоно. Цааш нь register / reset /
 * change-passcode нь verify.mn-ийнхтэй ЯГ адил `consumeVerifiedSession()`-ээр
 * claim хийнэ — provider-оос хамаарах ялгаа энэ файлаас гарахгүй.
 */

export type OtpIntent = "register" | "reset" | "change_passcode";

export type StartOtpResult =
  | { ok: true; sessionId: string; expiresAt: string }
  | {
      ok: false;
      /**
       * OTP_UNAVAILABLE — манай/WeSend-ийн талын асуудал: клиент verify.mn
       *   (хэрэглэгч өөрөө SMS илгээх) руу шилжүүлэх товч гаргана.
       * COOLDOWN / RECIPIENT_LIMITED / TOO_MANY_ATTEMPTS — хэрэглэгчийн
       *   хязгаар: fallback САНАЛ БОЛГОХГҮЙ (хязгаар тойрох зам болно).
       */
      error:
        | "OTP_UNAVAILABLE"
        | "COOLDOWN"
        | "RECIPIENT_LIMITED"
        | "TOO_MANY_ATTEMPTS";
      retryAfter?: number;
    };

export type CheckOtpResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "NOT_FOUND"
        | "WRONG_CODE"
        | "EXPIRED"
        | "TOO_MANY_ATTEMPTS"
        | "CHECK_FAILED";
      attemptsRemaining?: number;
    };

/** Хэрэглэгчийн буруугаас биш — fallback-ийг зөвшөөрнө. */
function reportUnavailable(err: unknown, phone: string) {
  const e = err instanceof WeSendError ? err : null;
  Sentry.captureException(err, {
    tags: { provider: "wesend", wesend_code: e?.code ?? "unknown" },
    extra: { status: e?.status, requestId: e?.requestId, phone: maskPhone(phone) },
  });
}

/**
 * Код илгээнэ. Intent-ийн шалгалт (бүртгэлтэй эсэх, нэвтэрсэн эсэх), rate
 * limit нь route-д — энд зөвхөн cooldown + WeSend + мөр хадгалах.
 */
export async function startOtp(
  phone: string,
  opts: { intent: OtpIntent; userId?: string | null },
): Promise<StartOtpResult> {
  const admin = createAdminClient();
  if (!admin || !isWeSendConfigured()) {
    if (process.env.WESEND_API_KEY && !isWeSendConfigured()) {
      Sentry.captureMessage(
        "WESEND_API_KEY is a sandbox key in production — OTP disabled",
        "error",
      );
    }
    return { ok: false, error: "OTP_UNAVAILABLE" };
  }

  // Resend cooldown — WeSend өөрөө хуучин кодыг хүчингүй болгодог ч SMS
  // бүрийг бид төлдөг тул товч дарах бүрт илгээхгүй.
  const since = new Date(
    Date.now() - SMS_OTP.resendCooldownSec * 1000,
  ).toISOString();
  const { data: recent } = await admin
    .from("verify_mn_sessions")
    .select("created_at")
    .eq("provider", "wesend")
    .eq("phone", phone)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (recent) {
    const age =
      (Date.now() - new Date((recent as { created_at: string }).created_at).getTime()) /
      1000;
    return {
      ok: false,
      error: "COOLDOWN",
      retryAfter: Math.max(1, Math.ceil(SMS_OTP.resendCooldownSec - age)),
    };
  }

  let verification;
  try {
    verification = await createVerify({
      to: phone,
      brand: SMS_OTP.brand,
      code_length: SMS_OTP.codeLength,
      code_type: "digits",
      ttl: SMS_OTP.ttlSec,
      locale: "mn",
    });
  } catch (err) {
    if (err instanceof WeSendError) {
      if (err.code === "recipient_rate_limited") {
        return {
          ok: false,
          error: "RECIPIENT_LIMITED",
          retryAfter: err.retryAfter ?? undefined,
        };
      }
      // Нэг дугаарт 24 цагт 10 буруу код — шинэ код ч олгохгүй.
      if (err.code === "max_attempts_reached") {
        return { ok: false, error: "TOO_MANY_ATTEMPTS" };
      }
    }
    reportUnavailable(err, phone);
    return { ok: false, error: "OTP_UNAVAILABLE" };
  }

  // SMS явсан (кредит хасагдсан) — сессийн мөр бичигдсэн эсэхээс үл хамаарна.
  await logSms(admin, "otp", verification);

  const { error } = await admin.from("verify_mn_sessions").insert({
    session_id: verification.id,
    provider: "wesend",
    intent: opts.intent,
    phone,
    user_id: opts.userId ?? null,
    expires_at: verification.expires_at,
  });
  if (error) {
    // SMS явсан ч мөргүйгээр register/reset үргэлжлэхгүй — fallback руу.
    reportUnavailable(
      new Error(`sms-otp session store failed: ${error.message}`),
      phone,
    );
    return { ok: false, error: "OTP_UNAVAILABLE" };
  }

  return {
    ok: true,
    sessionId: verification.id,
    expiresAt: verification.expires_at,
  };
}

async function setStatus(
  sessionId: string,
  status: "VERIFIED" | "EXPIRED",
): Promise<void> {
  const admin = createAdminClient();
  if (!admin) return;
  await admin
    .from("verify_mn_sessions")
    .update({
      status,
      ...(status === "VERIFIED" ? { verified_at: new Date().toISOString() } : {}),
    })
    .eq("session_id", sessionId)
    .eq("provider", "wesend")
    .eq("status", "PENDING");
}

/** Код шалгана; зөв бол мөрийг VERIFIED болгоно. */
export async function checkOtp(
  sessionId: string,
  code: string,
): Promise<CheckOtpResult> {
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "CHECK_FAILED" };

  const { data } = await admin
    .from("verify_mn_sessions")
    .select("status, consumed")
    .eq("session_id", sessionId)
    .eq("provider", "wesend")
    .maybeSingle();
  const row = data as { status: string; consumed: boolean } | null;
  if (!row || row.consumed) return { ok: false, error: "NOT_FOUND" };
  // Давтан даралт (сүлжээ тасарсны дараа) — аль хэдийн баталгаажсан.
  if (row.status === "VERIFIED") return { ok: true };
  if (row.status === "EXPIRED") return { ok: false, error: "EXPIRED" };

  try {
    const res = await checkVerify(sessionId, code);
    if (res.status === "approved") {
      await setStatus(sessionId, "VERIFIED");
      return { ok: true };
    }
    return { ok: false, error: "CHECK_FAILED" };
  } catch (err) {
    if (!(err instanceof WeSendError)) {
      Sentry.captureException(err);
      return { ok: false, error: "CHECK_FAILED" };
    }
    switch (err.code) {
      case "invalid_code":
        return {
          ok: false,
          error: "WRONG_CODE",
          attemptsRemaining: attemptsRemaining(err) ?? undefined,
        };
      case "max_attempts_reached":
        await setStatus(sessionId, "EXPIRED");
        return { ok: false, error: "TOO_MANY_ATTEMPTS" };
      case "verification_expired":
        await setStatus(sessionId, "EXPIRED");
        return { ok: false, error: "EXPIRED" };
      case "invalid_request": {
        // «Аль хэдийн approved» — өмнөх check WeSend дээр амжсан ч бидэнд
        // хариу нь ирээгүй. Төлөвийг дахин асууж сэргээнэ.
        try {
          const v = await getVerify(sessionId);
          if (v.status === "approved") {
            await setStatus(sessionId, "VERIFIED");
            return { ok: true };
          }
        } catch (e) {
          Sentry.captureException(e);
        }
        return { ok: false, error: "CHECK_FAILED" };
      }
      default:
        Sentry.captureException(err, {
          tags: { provider: "wesend", wesend_code: err.code },
          extra: { status: err.status, requestId: err.requestId },
        });
        return { ok: false, error: "CHECK_FAILED" };
    }
  }
}
