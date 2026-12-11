import { NextResponse } from "next/server";
import { z } from "zod";
import { SMS_OTP } from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";
import { findUserIdByPhone, isPhoneEmail } from "@/lib/auth/phone";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { checkRateLimit, enforceRateLimit, retryMessage } from "@/lib/rate-limit";
import { startOtp } from "@/lib/sms-otp";

const schema = z.object({
  /** change_passcode-д үл тоомсорлоно — утсыг сессээс авна. */
  phone: z
    .string()
    .regex(/^\d{8}$/u)
    .optional(),
  intent: z.enum(["register", "reset", "change_passcode"]),
});

/** Клиент verify.mn (хэрэглэгч өөрөө SMS илгээх) руу шилжих ёстой. */
const unavailable = () =>
  NextResponse.json(
    { error: "OTP_UNAVAILABLE", fallback: "verify_mn" },
    { status: 503 },
  );

/**
 * WeSend-ээр 6 оронтой код илгээнэ (туг `sms_otp`, 0205). Хариу:
 * `{ sessionId, expiresAt, resendAfterSec }` — код хэзээ ч буцахгүй. Дараа нь
 * `/api/auth/otp/check` → VERIFIED → одоогийн register / reset /
 * change-passcode `sessionId`-аар.
 */
export async function POST(req: Request) {
  if (!(await isFeatureEnabled("sms_otp"))) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_PHONE" }, { status: 400 });
  }
  const { intent } = parsed.data;

  // Нууц код солих: зөвхөн нэвтэрсэн утас-passcode данс, өөрийн дугаар руу.
  let userId: string | null = null;
  let phone = parsed.data.phone ?? "";
  const supabase = await createClient();
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userId = user?.id ?? null;
    if (intent === "change_passcode") {
      if (!user || !isPhoneEmail(user.email)) {
        return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
      }
      phone = user.email!.split("@")[0];
    }
  } else if (intent === "change_passcode") {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  if (!/^\d{8}$/u.test(phone)) {
    return NextResponse.json({ error: "INVALID_PHONE" }, { status: 400 });
  }

  // WeSend руу залгахаас ӨМНӨ — SMS бүрийг бид төлдөг.
  const limitedIp = await enforceRateLimit("otpSendIp", req);
  if (limitedIp) return limitedIp;
  const limitedPhone = await enforceRateLimit("otpSendPhone", req, {
    subject: phone,
    subjectKind: "phone",
  });
  if (limitedPhone) return limitedPhone;

  // SMS-ийн мөнгө төлөхөөс өмнө утгагүй урсгалыг таслана.
  if (intent === "register" || intent === "reset") {
    const registered = Boolean(await findUserIdByPhone(phone));
    if (intent === "register" && registered) {
      return NextResponse.json({ error: "ALREADY_REGISTERED" }, { status: 409 });
    }
    if (intent === "reset" && !registered) {
      return NextResponse.json({ error: "NOT_REGISTERED" }, { status: 404 });
    }
  }

  // Өдрийн нийт дээд хязгаар — давбал зардалгүй verify.mn руу.
  const global = await checkRateLimit("otpSendGlobal", req, {
    subject: "otp-send",
    subjectKind: "global",
  });
  if (!global.ok) return unavailable();

  const result = await startOtp(phone, { intent, userId });
  if (result.ok) {
    return NextResponse.json({
      sessionId: result.sessionId,
      expiresAt: result.expiresAt,
      resendAfterSec: SMS_OTP.resendCooldownSec,
    });
  }

  switch (result.error) {
    case "OTP_UNAVAILABLE":
      return unavailable();
    case "TOO_MANY_ATTEMPTS":
      return NextResponse.json(
        {
          error: "TOO_MANY_ATTEMPTS",
          message:
            "Энэ дугаарт хэт олон буруу код оруулсан байна. Маргааш дахин оролдоно уу.",
        },
        { status: 429 },
      );
    default: {
      const retryAfter = result.retryAfter ?? 60;
      const res = NextResponse.json(
        {
          error: result.error,
          retryAfter,
          message:
            result.error === "COOLDOWN"
              ? `Код саяхан илгээгдсэн. ${retryAfter} секундын дараа дахин илгээнэ үү.`
              : retryMessage(retryAfter),
        },
        { status: 429 },
      );
      res.headers.set("Retry-After", String(retryAfter));
      return res;
    }
  }
}
