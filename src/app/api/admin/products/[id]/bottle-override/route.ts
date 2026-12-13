import { NextResponse } from "next/server";
import { z } from "zod";
import { revalidatePublic } from "@/lib/cache";
import { ASSIGNABLE_BOTTLE_STYLES, ML_SIZES } from "@/lib/constants";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { isSupabaseConfigured } from "@/lib/env";
import { getStaffUser } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Нэг бараа/хэмжээг савны түгжээнээс чөлөөлөх (0095).
 *
 * Ховор тохиолдолд «эрэгтэй үнэрийг unisex саванд хийж явуулъя» гэж админ
 * шийддэг. Түгжээг бүхэлд нь нээвэл тэр өнгийн БҮХ бараа нээгдэх тул ганц
 * мөрийн зөвшөөрөл өгнө. Сав ирээд түгжээ нээгдэхэд savны нөөцийн хуудас
 * эдгээрийг цуцлахыг санал болгоно.
 */
const schema = z.object({
  ml: z
    .number()
    .int()
    .refine((v) => (ML_SIZES as readonly number[]).includes(v)),
  override: z.boolean(),
  /**
   * Савны тоон горимд (vial_inventory, 0152) заавал: орлох савны өнгө —
   * тэр саванд цутгаж, тэр савны тооноос хасагдана.
   */
  style: z.enum(ASSIGNABLE_BOTTLE_STYLES).nullable().optional(),
});

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "VALIDATION" }, { status: 400 });
  }
  if (!isSupabaseConfigured) return NextResponse.json({ demo: true });

  const staff = await getStaffUser();
  if (!staff) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const supabase = createAdminClient();
  if (!supabase) return NextResponse.json({ error: "NO_DB" }, { status: 500 });

  // Тоон горимд override нь «аль саванд» гэдгийг заавал хадгална (§2.2 E).
  const vialsOn = await isFeatureEnabled("vial_inventory");
  if (vialsOn && parsed.data.override && !parsed.data.style) {
    return NextResponse.json(
      { error: "Аль саванд цутгах вэ? Савны өнгийг сонгоно уу." },
      { status: 400 },
    );
  }

  // `select()` нь хөндөгдсөн мөрийг буцаана: тэр бараанд тэр хэмжээ огт
  // байхгүй бол UPDATE нь 0 мөр засаад чимээгүй амжилттай болох тул админ
  // чөлөөлөгдсөн гэж итгээд үлдэнэ.
  const { data, error } = await supabase
    .from("product_variants")
    .update({
      bottle_override: parsed.data.override,
      ...(vialsOn
        ? {
            bottle_override_style: parsed.data.override
              ? (parsed.data.style ?? null)
              : null,
          }
        : {}),
    })
    .eq("product_id", id)
    .eq("ml", parsed.data.ml)
    .select("id");

  if (error) {
    // 42703 = bottle_override багана байхгүй — 0095 ажиллаагүй.
    if ((error as { code?: string }).code === "42703") {
      return NextResponse.json({ error: "NOT_MIGRATED" }, { status: 503 });
    }
    return NextResponse.json({ error: "UPDATE_FAILED" }, { status: 500 });
  }
  if (((data as { id: string }[] | null) ?? []).length === 0) {
    return NextResponse.json({ error: "VARIANT_NOT_FOUND" }, { status: 404 });
  }

  revalidatePublic();
  return NextResponse.json({ ok: true });
}
