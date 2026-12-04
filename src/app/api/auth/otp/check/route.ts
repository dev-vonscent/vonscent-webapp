import { NextResponse } from "next/server";
import { z } from "zod";
import { SMS_OTP } from "@/lib/constants";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { enforceRateLimit } from "@/lib/rate-limit";
import { checkOtp } from "@/lib/sms-otp";

const schema = z.object({
  sessionId: z.string().min(1).max(128),
  code: z.string().regex(new RegExp(`^\\d{${SMS_OTP.codeLength}}$`, "u")),
});

const STATUS = {
  NOT_FOUND: 400,
  WRONG_CODE: 400,
  EXPIRED: 410,
  TOO_MANY_ATTEMPTS: 429,
  CHECK_FAILED: 502,
} as const;

/**
 * WeSend-ийн кодыг шалгана (туг `sms_otp`). Зөв бол сесс VERIFIED болж,
 * клиент `sessionId`-аа register / reset / change-passcode руу дамжуулна.
 */
export async function POST(req: Request) {
  if (!(await isFeatureEnabled("sms_otp"))) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID" }, { status: 400 });
  }

  const limited = await enforceRateLimit("otpCheck", req);
  if (limited) return limited;

  const result = await checkOtp(parsed.data.sessionId, parsed.data.code);
  if (result.ok) return NextResponse.json({ ok: true });

  return NextResponse.json(
    {
      error: result.error,
      ...(result.attemptsRemaining != null
        ? { attemptsRemaining: result.attemptsRemaining }
        : {}),
    },
    { status: STATUS[result.error] },
  );
}
