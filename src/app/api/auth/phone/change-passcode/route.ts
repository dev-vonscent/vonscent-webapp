import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  PASSCODE_RE,
  checkLoginAttempts,
  clearLoginAttempts,
  consumeVerifiedSession,
  derivePassword,
  isPhoneEmail,
  phoneEmail,
  recordFailedLogin,
} from "@/lib/auth/phone";
import { isFeatureEnabled } from "@/lib/feature-flags";

/**
 * Хоёр хувилбар:
 * - `{ current, next }` — одоогийн кодоор (үргэлж ажиллана; туг хаалттай үед
 *   цорын ганц, мөн хуучин кэшлэгдсэн JS-ийн зам).
 * - `{ sessionId, next }` — өөрийн дугаар руу ирсэн SMS кодоор баталгаажсан
 *   сесс (туг `sms_otp`): одоогийн кодоо мартсан хүн ч солино.
 */
const schema = z.union([
  z.object({
    current: z.string().regex(PASSCODE_RE),
    next: z.string().regex(PASSCODE_RE),
  }),
  z.object({
    sessionId: z.string().min(1).max(128),
    next: z.string().regex(PASSCODE_RE),
  }),
]);

/**
 * Change the 4-digit passcode from inside the profile. Requires the current
 * passcode (so a stolen open session can't silently take the account over)
 * and rides the same per-phone lockout as login — this is just as much a
 * passcode-guessing surface.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID" }, { status: 400 });
  }
  const { next } = parsed.data;

  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "NO_DB" }, { status: 500 });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !isPhoneEmail(user.email)) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  const phone = user.email!.split("@")[0];

  if ("sessionId" in parsed.data) {
    if (!(await isFeatureEnabled("sms_otp"))) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    // Сесс нь ЭНЭ хэрэглэгчийн утсаар баталгаажсан байх ёстой — өөр дугаарын
    // кодоор хүний данс солихоос.
    const session = await consumeVerifiedSession(parsed.data.sessionId, {
      intent: "change_passcode",
      phone,
    });
    if (!session.ok) {
      return NextResponse.json({ error: "NOT_VERIFIED" }, { status: 400 });
    }
  } else {
    const gate = await checkLoginAttempts(phone);
    if (!gate.ok) {
      return NextResponse.json(
        { error: "LOCKED", minutes: gate.lockedForMinutes },
        { status: 429 },
      );
    }

    // Verify the current passcode by signing in with it — the only way
    // Supabase lets us check a password. It re-signs the same session.
    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email: phoneEmail(phone),
      password: derivePassword(parsed.data.current),
    });
    if (verifyError) {
      await recordFailedLogin(phone);
      return NextResponse.json({ error: "WRONG_PASSCODE" }, { status: 401 });
    }
  }

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "NO_DB" }, { status: 500 });
  const password = derivePassword(next);
  const { error } = await admin.auth.admin.updateUserById(user.id, {
    password,
  });
  if (error) {
    return NextResponse.json({ error: "UPDATE_FAILED" }, { status: 500 });
  }

  await clearLoginAttempts(phone);

  // Admin password update revokes EVERY session of the user, this one
  // included — other devices signing out is intended, but the device that
  // just changed the passcode must stay in. Sign in again with the new
  // passcode so it gets a fresh session.
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: phoneEmail(phone),
    password,
  });
  if (signInError) {
    return NextResponse.json({ error: "SIGNIN_FAILED" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
