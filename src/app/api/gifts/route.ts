import { NextResponse } from "next/server";
import { fetchProducts } from "@/features/products/api";
import { getGiftSettings } from "@/features/content/api";
import { GIFT_SAMPLE_ML, GIFT_THRESHOLD } from "@/lib/constants";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { createPublicClient } from "@/lib/supabase/public";
import { callRpc } from "@/lib/supabase/rpc";

/**
 * Савны тоон нөөц (0152) нээлттэй бөгөөд 1ml сав дууссан / хаалттай бол
 * бэлэг цутгах сав алга — сонгох хэсэг урьдчилан идэвхгүй (plan §10).
 * `vials` RLS-тэй тул anon-оор шууд уншихгүй — definer RPC (0157).
 */
async function giftVialOut(): Promise<boolean> {
  if (!(await isFeatureEnabled("vial_inventory"))) return false;
  const supabase = createPublicClient();
  if (!supabase) return false;
  const { data } = await callRpc<boolean>(supabase, "gift_vial_available", {});
  return data === false;
}

/**
 * Бэлгийн санд буй уснууд — сагс, checkout хоёулаа эндээс уншина (backlog A2).
 * Зөвхөн бодитоор байгаа, нийтлэгдсэн, 1мл-ээ гаргах үлдэгдэлтэй нь буцна.
 */
export async function GET() {
  // `gift_samples` хаалттай (2026-11-д болиулсан) бол сангийн тохиргооноос
  // үл хамааран бэлэг огт байхгүй — сагс, checkout юу ч харуулахгүй.
  const [flagOn, settings] = await Promise.all([
    isFeatureEnabled("gift_samples"),
    getGiftSettings(),
  ]);
  if (!flagOn || !settings.enabled || settings.productIds.length === 0) {
    return NextResponse.json({
      enabled: false,
      threshold: GIFT_THRESHOLD,
      products: [],
    });
  }

  if (await giftVialOut()) {
    return NextResponse.json({
      enabled: true,
      threshold: GIFT_THRESHOLD,
      sampleMl: GIFT_SAMPLE_ML,
      products: [],
      vialOut: true,
    });
  }

  const all = await fetchProducts();
  const pool = new Set(settings.productIds);
  const products = all
    .filter(
      (p) => pool.has(p.id) && !p.soldOut && p.availableMl >= GIFT_SAMPLE_ML,
    )
    .map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand,
      // Бэлгийн мөрийг хүйсээр бүлэглэнэ — хэрэглэгчид эмэгтэй/эрэгтэй
      // усаа мэдэлгүй сонгоод дараа нь гомдоллосон (2026-11).
      gender: p.gender,
      image: p.images[0]?.url ?? null,
    }));

  return NextResponse.json({
    enabled: true,
    threshold: GIFT_THRESHOLD,
    sampleMl: GIFT_SAMPLE_ML,
    products,
  });
}
