import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  PASSCODE_RE,
  checkLoginAttempts,
  clearLoginAttempts,
  derivePassword,
  phoneEmail,
  recordFailedLogin,
} from "@/lib/auth/phone";
import {
  checkRateLimit,
  peekRateLimit,
  tooManyRequests,
} from "@/lib/rate-limit";

const schema = z.object({
  phone: z.string().regex(/^\d{8}$/u),
  passcode: z.string().regex(PASSCODE_RE),
});

/**
 * Phone + passcode sign-in. A 4-digit passcode is brute-forceable, so wrong
 * attempts are counted per phone and the phone locks for 15 minutes after 5
 * misses — this route is the only path that can try passcodes (the real
 * Supabase password is peppered server-side). The per-phone lock doesn't stop
 * one client spraying a common passcode across many phones, so wrong attempts
 * are also counted per IP (`loginFailIp`); successful sign-ins aren't, so
 * users sharing a carrier NAT IP aren't locked out.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID" }, { status: 400 });
  }
  const { phone, passcode } = parsed.data;

  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "NO_DB" }, { status: 500 });

  const ipGate = await peekRateLimit("loginFailIp", req);
  if (!ipGate.ok) return tooManyRequests("loginFailIp", ipGate);

  const gate = await checkLoginAttempts(phone);
  if (!gate.ok) {
    return NextResponse.json(
      { error: "LOCKED", minutes: gate.lockedForMinutes },
      { status: 429 },
    );
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: phoneEmail(phone),
    password: derivePassword(passcode),
  });
  if (error) {
    // Хориглосон данс (profiles.is_blocked → auth banned_until, 0213) —
    // буруу оролдлогод тооцохгүй, ойлгомжтой хариу.
    if (error.code === "user_banned") {
      return NextResponse.json({ error: "BLOCKED" }, { status: 403 });
    }
    const [left] = await Promise.all([
      recordFailedLogin(phone),
      checkRateLimit("loginFailIp", req),
    ]);
    return NextResponse.json(
      { error: "WRONG_CREDENTIALS", ...(left != null ? { left } : {}) },
      { status: 401 },
    );
  }

  await clearLoginAttempts(phone);
  return NextResponse.json({ ok: true });
}
