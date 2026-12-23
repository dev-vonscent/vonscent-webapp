import { NextResponse, after } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { getStaffUser } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncWeSendContact } from "@/lib/wesend-contacts";
import {
  ADMIN_POINTS_ADJUST_MAX,
  ADMIN_POINTS_NOTE_MAX,
  STAFF_ROLES,
  type Role,
} from "@/lib/constants";

const schema = z.object({
  role: z
    .enum(["guest", "customer", "courier", "operator", "super_admin"])
    .optional(),
  loyaltyPoints: z.number().int().nonnegative().optional(),
  /** ±дүн + заавал шалтгаан (0242) — нийт үлдэгдлийг дарж бичихийн оронд. */
  pointsAdjust: z
    .object({
      delta: z
        .number()
        .int()
        .refine((n) => n !== 0, "ZERO")
        .refine((n) => Math.abs(n) <= ADMIN_POINTS_ADJUST_MAX, "TOO_LARGE"),
      note: z.string().trim().min(1).max(ADMIN_POINTS_NOTE_MAX),
    })
    .optional(),
  isBlocked: z.boolean().optional(),
});

/** Update a customer's role / loyalty / blocked flag. Role changes need super_admin. */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "VALIDATION" }, { status: 400 });
  }

  if (!isSupabaseConfigured) return NextResponse.json({ demo: true });

  const staff = await getStaffUser();
  if (!staff) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  if (parsed.data.role !== undefined && staff.role !== "super_admin") {
    return NextResponse.json({ error: "FORBIDDEN_ROLE" }, { status: 403 });
  }

  // Өөрийнхөө эрхийг бууруулах / өөрийгөө хориглох нь буцаах хүнгүй алдаа
  // (super_admin ганцаараа бол бүр системээс түгжигдэнэ).
  if (
    id === staff.id &&
    (parsed.data.role !== undefined || parsed.data.isBlocked === true)
  ) {
    return NextResponse.json({ error: "SELF_CHANGE" }, { status: 400 });
  }

  const supabase = createAdminClient();
  if (!supabase) return NextResponse.json({ error: "NO_DB" }, { status: 500 });

  const update: Record<string, unknown> = {};
  if (parsed.data.role !== undefined) update.role = parsed.data.role;
  if (parsed.data.isBlocked !== undefined)
    update.is_blocked = parsed.data.isBlocked;

  // Хоригийн төлөв үнэхээр солигдсон эсэх — давтан хүсэлт WeSend-д
  // marketing.sms=true илгээж `unknown` харилцагчийг «зөвшөөрсөн» болгохгүй.
  let blockChanged = false;
  if (parsed.data.isBlocked !== undefined) {
    const { data: before } = await supabase
      .from("profiles")
      .select("is_blocked, role")
      .eq("id", id)
      .maybeSingle();
    const target = before as { is_blocked: boolean; role: Role } | null;
    // Оператор ажилтныг (super_admin-ийг ч) хориглож чаддаг байв — эрх
    // солихтой адил super_admin шаардана.
    if (
      target &&
      STAFF_ROLES.includes(target.role) &&
      staff.role !== "super_admin"
    ) {
      return NextResponse.json({ error: "FORBIDDEN_ROLE" }, { status: 403 });
    }
    blockChanged = Boolean(target?.is_blocked) !== parsed.data.isBlocked;
  }

  if (Object.keys(update).length > 0) {
    const { error } = await supabase
      .from("profiles")
      .update(update)
      .eq("id", id);
    if (error)
      return NextResponse.json({ error: "UPDATE_FAILED" }, { status: 500 });
  }

  // V point-ийг RPC-ээр: үлдэгдэлтэй хамт зөрүүг онооны түүхэнд
  // (`admin_adjust`, хэн зассан) бичнэ (0240).
  if (parsed.data.loyaltyPoints !== undefined) {
    const { error } = await supabase.rpc("admin_set_loyalty_points", {
      p_user: id,
      p_points: parsed.data.loyaltyPoints,
      p_actor: staff.id,
    });
    if (error)
      return NextResponse.json({ error: "UPDATE_FAILED" }, { status: 500 });
  }

  if (parsed.data.pointsAdjust !== undefined) {
    const { delta, note } = parsed.data.pointsAdjust;
    const { error } = await supabase.rpc("admin_adjust_loyalty_points", {
      p_user: id,
      p_delta: delta,
      p_note: note,
      p_actor: staff.id,
    });
    if (error) {
      const code = error.message.includes("INSUFFICIENT_POINTS")
        ? "INSUFFICIENT_POINTS"
        : "UPDATE_FAILED";
      return NextResponse.json(
        { error: code },
        { status: code === "UPDATE_FAILED" ? 500 : 400 },
      );
    }
  }

  // Хориглосон хэрэглэгчид сурталчилгаа явахгүй (marketing.sms=false). Хоригийг
  // нээхэд манай тавьсан false-ыг цуцална — хэрэглэгч өөрөө татгалзсан бол
  // contactFromProfile false хэвээр үлдээнэ.
  const isBlocked = parsed.data.isBlocked;
  if (blockChanged && isBlocked !== undefined) {
    after(() =>
      syncWeSendContact(supabase, id, { marketingOptIn: !isBlocked }),
    );
  }

  return NextResponse.json({ ok: true });
}
