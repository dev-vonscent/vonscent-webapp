import { NextResponse } from "next/server";
import { z } from "zod";
import { extrasAdminGate } from "@/features/extras/admin-route";
import { isFeatureEnabled } from "@/lib/feature-flags";

/**
 * Үлдэгдэлтэй шилний эх үнэртэн — маягт сонгосон даруйд брэнд, нэр, хүйс,
 * зураг, декантад үлдсэн ml-ийг автоматаар бөглөнө (plan §7.2).
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const gate = await extrasAdminGate();
  if ("error" in gate) return gate.error;
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Буруу хүсэлт." }, { status: 400 });
  }
  const { data } = await gate.supabase
    .from("products")
    .select(
      "id, name, brand, gender, bottle_ml, inventory(available_ml), product_images(url, cutout_url, sort_order, is_visible)",
    )
    .eq("id", id)
    .maybeSingle();
  const p = data as {
    id: string;
    name: string;
    brand: string;
    gender: string;
    bottle_ml: number;
    inventory: { available_ml: number | null } | null;
    product_images:
      | {
          url: string;
          cutout_url: string | null;
          sort_order: number;
          is_visible: boolean;
        }[]
      | null;
  } | null;
  if (!p) {
    return NextResponse.json({ error: "Үнэртэн олдсонгүй." }, { status: 404 });
  }
  // Шилний зураг болж хуулагдана — cutout (тунгалаг сав) байвал түүнийг
  // (туг `packshot_cutout`), барааны карттай ижил харагдана.
  const cutoutOn = await isFeatureEnabled("packshot_cutout");
  const main = (p.product_images ?? [])
    .filter((i) => i.is_visible)
    .sort((a, b) => a.sort_order - b.sort_order)[0];
  const image = main ? (cutoutOn && main.cutout_url) || main.url : null;
  return NextResponse.json({
    id: p.id,
    name: p.name,
    brand: p.brand,
    gender: p.gender,
    bottleMl: p.bottle_ml,
    image,
    availableMl: p.inventory?.available_ml ?? 0,
  });
}
