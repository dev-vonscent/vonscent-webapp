import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { isSupabaseConfigured } from "@/lib/env";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { smsMarketingPatchSchema } from "@/lib/validators/sms-marketing";
import { syncWeSendContact } from "@/lib/wesend-contacts";

export const dynamic = "force-dynamic";

/** Туг → сан → нэвтэрсэн хэрэглэгч. Хаалттай бол 404 (body-г ч уншихгүй). */
async function gate() {
  if (!(await isFeatureEnabled("sms_marketing"))) {
    return {
      response: NextResponse.json({ error: "NOT_FOUND" }, { status: 404 }),
    } as const;
  }
  if (!isSupabaseConfigured) {
    return {
      response: NextResponse.json({ error: "NO_DB" }, { status: 503 }),
    } as const;
  }
  const supabase = await createClient();
  const user = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (!user) {
    return {
      response: NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 }),
    } as const;
  }
  const admin = createAdminClient();
  if (!admin) {
    return {
      response: NextResponse.json({ error: "NO_DB" }, { status: 500 }),
    } as const;
  }
  return { admin, user } as const;
}

/** Хямдрал, урамшууллын SMS авах эсэх (туг `sms_marketing`, 0214). */
export async function GET() {
  const g = await gate();
  if ("response" in g) return g.response;

  const { data, error } = await g.admin
    .from("profiles")
    .select("sms_marketing_opt_out_at")
    .eq("id", g.user.id)
    .maybeSingle();
  if (error) {
    Sentry.captureException(error);
    return NextResponse.json({ error: "READ_FAILED" }, { status: 500 });
  }
  const row = data as { sms_marketing_opt_out_at: string | null } | null;
  return NextResponse.json(
    { enabled: !row?.sms_marketing_opt_out_at },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

/**
 * Асаах / унтраах. Сан нь үнэний эх сурвалж: эхлээд санд бичээд дараа нь
 * WeSend-д синк хийнэ. Синк бүтэлгүйтвэл (Sentry) `synced: false` — сан
 * зөв хэвээр, script дахин ажиллахад WeSend-д засагдана.
 */
export async function PATCH(req: Request) {
  const g = await gate();
  if ("response" in g) return g.response;

  const limited = await enforceRateLimit("smsMarketingToggle", req, {
    subject: g.user.id,
  });
  if (limited) return limited;

  const body = await req.json().catch(() => null);
  const parsed = smsMarketingPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "VALIDATION" }, { status: 400 });
  }
  const { enabled } = parsed.data;

  const { error } = await g.admin
    .from("profiles")
    .update({
      sms_marketing_opt_out_at: enabled ? null : new Date().toISOString(),
    })
    .eq("id", g.user.id);
  if (error) {
    Sentry.captureException(error);
    return NextResponse.json({ error: "SAVE_FAILED" }, { status: 500 });
  }

  // Асаасан нь хэрэглэгчийн шууд зөвшөөрөл → WeSend-д `subscribed`.
  const synced = await syncWeSendContact(g.admin, g.user.id, {
    marketingOptIn: enabled,
  });
  return NextResponse.json({ ok: true, enabled, synced });
}
