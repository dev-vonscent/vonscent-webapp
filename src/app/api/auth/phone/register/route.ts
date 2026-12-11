import { NextResponse, after } from "next/server";
import { z } from "zod";
import * as Sentry from "@sentry/nextjs";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  PASSCODE_RE,
  consumeVerifiedSession,
  derivePassword,
  findUserIdByPhone,
  phoneEmail,
} from "@/lib/auth/phone";
import { syncWeSendContact } from "@/lib/wesend-contacts";

const schema = z.object({
  sessionId: z.string().min(1),
  passcode: z.string().regex(PASSCODE_RE),
  fullName: z.string().max(120).optional(),
});

/**
 * Create a phone account after a verify.mn session went VERIFIED: consume
 * the session, create the Supabase user under the synthetic email, then sign
 * the browser in (cookies set by the server client).
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID" }, { status: 400 });
  }
  const { sessionId, passcode, fullName } = parsed.data;

  const admin = createAdminClient();
  const supabase = await createClient();
  if (!admin || !supabase) {
    return NextResponse.json({ error: "NO_DB" }, { status: 500 });
  }

  // WeSend-ийн сесс intent-тэй (0205) — өөр урсгалд (ж: change_passcode)
  // баталгаажсан сессийг энд ашиглуулахгүй. verify.mn-ийн мөр intent=null.
  const session = await consumeVerifiedSession(sessionId, {
    intent: "register",
  });
  if (!session.ok) {
    return NextResponse.json({ error: "NOT_VERIFIED" }, { status: 400 });
  }

  if (await findUserIdByPhone(session.phone)) {
    return NextResponse.json({ error: "ALREADY_REGISTERED" }, { status: 409 });
  }

  const password = derivePassword(passcode);
  const { data: created, error: createError } =
    await admin.auth.admin.createUser({
      email: phoneEmail(session.phone),
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName ?? "" },
    });
  if (createError || !created.user) {
    return NextResponse.json({ error: "CREATE_FAILED" }, { status: 500 });
  }

  // handle_new_user() made the profile row; stamp the verified phone on it.
  await admin
    .from("profiles")
    .update({ phone: session.phone, phone_verified: true })
    .eq("id", created.user.id);

  // Маркетинг SMS-ийн жагсаалт (туг `sms_marketing`) — хариуг удаашруулахгүй,
  // алдаа нь бүртгэлийг унагахгүй (дотроо Sentry).
  const newUserId = created.user.id;
  after(() => syncWeSendContact(admin, newUserId));

  // Бүртгэлийн купон (0135). Туг/кампанит ажлыг RPC өөрөө шалгана — хаалттай
  // үед юу ч үүсгэхгүй. Алдаа нь бүртгэлийг унагахгүй: хэрэглэгч купонгүй
  // ч нэвтэрч чадах нь илүү чухал.
  const { error: grantError } = await admin.rpc("grant_signup_coupons", {
    p_user: created.user.id,
    p_phone: session.phone,
  });
  if (grantError) {
    Sentry.captureException(
      new Error(`grant_signup_coupons: ${grantError.message}`),
    );
  }

  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: phoneEmail(session.phone),
    password,
  });
  if (signInError) {
    return NextResponse.json({ error: "SIGNIN_FAILED" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
