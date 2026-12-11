import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getStaffUser } from "@/lib/auth/guard";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { createAdminClient } from "@/lib/supabase/admin";
import { ubToday } from "@/lib/time";
import { smsUsageManualSchema } from "@/lib/validators/sms-usage";

/**
 * WeSend-ийн самбараас (bulk) илгээсэн SMS-ийн зардлыг гараар нэмнэ (туг
 * `sms_usage`, 0217). Staff (operator, super_admin).
 */
export async function POST(req: Request) {
  if (!(await isFeatureEnabled("sms_usage"))) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  if (!isSupabaseConfigured) return NextResponse.json({ demo: true });

  const staff = await getStaffUser();
  if (!staff) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });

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

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "NO_DB" }, { status: 500 });

  const { error } = await admin.from("sms_log").insert({
    kind: "manual",
    note,
    messages,
    credits,
    // УБ-ын тухайн өдрийн үд — сарын хил дээр аль сард орох нь тодорхой.
    created_at: `${sentOn}T12:00:00+08:00`,
    created_by: staff.id,
  });
  if (error) {
    return NextResponse.json({ error: "Хадгалж чадсангүй." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
