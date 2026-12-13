import { NextResponse } from "next/server";
import { z } from "zod";
import { revalidatePublic } from "@/lib/cache";
import {
  ASSIGNABLE_BOTTLE_STYLES,
  type BottleStyle,
} from "@/lib/constants";
import { isSupabaseConfigured } from "@/lib/env";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getStaffUser } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { replaceBottleImage } from "@/features/admin/bottle-image";
import { defaultVialStyle } from "@/lib/vials";
import type { Gender } from "@/db/types";

/**
 * Засах хуудасны «Сав» сонголт.
 *
 * - `{ style }` — зөвхөн галерейн савны зургийг солих / хасах (null). Туг
 *   `vial_inventory` хаалттай үеийн хуучин горим.
 * - `{ vial, gallery }` — цутгах сав (`products.vial_style`, "auto" = хүйсээр)
 *   ба галерейн савны зургийг НЭГ дор: зураг нь цутгах савны өнгөөр солигдоно,
 *   `gallery: false` бол хасагдана. Зөвхөн туг нээлттэй үед.
 *
 * Үүсгэх үед `bottleStyle`-ээр нэмдэгтэй ижил эх хувиас хуулна.
 */
const schema = z.union([
  z.object({ style: z.enum(ASSIGNABLE_BOTTLE_STYLES).nullable() }).strict(),
  z
    .object({
      vial: z.enum([...ASSIGNABLE_BOTTLE_STYLES, "auto"]),
      gallery: z.boolean(),
    })
    .strict(),
]);

export async function PUT(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "VALIDATION" }, { status: 400 });
  }
  if (!isSupabaseConfigured) return NextResponse.json({ demo: true });

  const staff = await getStaffUser();
  if (!staff) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });

  const input = parsed.data;
  if ("vial" in input && !(await isFeatureEnabled("vial_inventory"))) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const supabase = createAdminClient();
  if (!supabase) return NextResponse.json({ error: "NO_DB" }, { status: 500 });

  const { data } = await supabase
    .from("products")
    .select("slug, gender")
    .eq("id", id)
    .maybeSingle();
  const product = data as { slug: string; gender: Gender } | null;
  if (!product) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  let style: BottleStyle | null;
  if ("vial" in input) {
    const vialStyle = input.vial === "auto" ? null : input.vial;
    const { error } = await supabase
      .from("products")
      .update({ vial_style: vialStyle })
      .eq("id", id);
    if (error) {
      return NextResponse.json({ error: "UPDATE_FAILED" }, { status: 500 });
    }
    style = input.gallery
      ? (vialStyle ?? defaultVialStyle(product.gender))
      : null;
  } else {
    style = input.style;
  }

  const ok = await replaceBottleImage(supabase, id, product.slug, style);
  if (!ok) {
    return NextResponse.json({ error: "UPDATE_FAILED" }, { status: 500 });
  }
  revalidatePublic();
  return NextResponse.json({ ok: true });
}
