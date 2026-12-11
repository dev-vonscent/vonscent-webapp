import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getStaffUser } from "@/lib/auth/guard";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { createAdminClient } from "@/lib/supabase/admin";
import { ubToday } from "@/lib/time";
import { smsUsageManualSchema } from "@/lib/validators/sms-usage";

type Ctx = { params: Promise<{ id: string }> };
type Guard =
  | { res: NextResponse }
  | { id: number; staffId: string; admin: NonNullable<ReturnType<typeof createAdminClient>> };

/** Туг → demo → staff → дугаар → сан; гараар нэмсэн мөрөнд л хүрнэ. */
async function guard(ctx: Ctx): Promise<Guard> {
  if (!(await isFeatureEnabled("sms_usage"))) {
    return { res: NextResponse.json({ error: "NOT_FOUND" }, { status: 404 }) };
  }
  if (!isSupabaseConfigured) return { res: NextResponse.json({ demo: true }) };

  const staff = await getStaffUser();
  if (!staff) {
    return { res: NextResponse.json({ error: "FORBIDDEN" }, { status: 403 }) };
  }

  const { id } = await ctx.params;
  if (!/^\d+$/u.test(id)) {
    return { res: NextResponse.json({ error: "NOT_FOUND" }, { status: 404 }) };
  }

  const admin = createAdminClient();
  if (!admin) {
    return { res: NextResponse.json({ error: "NO_DB" }, { status: 500 }) };
  }
  return { id: Number(id), staffId: staff.id, admin };
}

/**
 * Админ буруу оруулсан мөрөө засна (0217). Сайтын автомат бүртгэл
 * (`otp`, `coupon_expiry`) засагдахгүй — `kind = 'manual'` шүүлтүүр.
 */
export async function PATCH(req: Request, ctx: Ctx) {
  const g = await guard(ctx);
  if ("res" in g) return g.res;

  const parsed = smsUsageManualSchema.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "Талбаруудаа шалгана уу." }, { status: 400 });
  }
  const { sentOn, note, messages, credits } = parsed.data;
  if (sentOn > ubToday()) {
    return NextResponse.json(
      { error: "Ирээдүйн огноо оруулах боломжгүй." },
      { status: 400 },
    );
  }

  const { data, error } = await g.admin
    .from("sms_log")
    .update({
      note,
      messages,
      credits,
      created_at: `${sentOn}T12:00:00+08:00`,
    })
    .eq("id", g.id)
    .eq("kind", "manual")
    .select("id");
  if (error) {
    return NextResponse.json({ error: "Хадгалж чадсангүй." }, { status: 500 });
  }
  if (!data?.length) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

/** Гараар нэмсэн мөрийг устгана — сайтын автомат бүртгэлд хүрэхгүй. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const g = await guard(ctx);
  if ("res" in g) return g.res;

  const { error } = await g.admin
    .from("sms_log")
    .delete()
    .eq("id", g.id)
    .eq("kind", "manual");
  if (error) {
    return NextResponse.json({ error: "Устгаж чадсангүй." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
