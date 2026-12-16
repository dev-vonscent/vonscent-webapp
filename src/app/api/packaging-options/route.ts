import { NextResponse } from "next/server";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getShopPackagingOptions } from "@/features/packaging/shop-api";

export const dynamic = "force-dynamic";

/**
 * Checkout-ийн бэлгийн боолтын сонголтууд (0226/0226). Туг хаалттай бол
 * 404 — клиент хуучин үнэгүй «Бэлгийн боолт» chip-ээ харуулна. Нөөц
 * хөдөлдөг тул кэшгүй; зөвхөн checkout нээгдэхэд нэг удаа дуудагдана.
 */
export async function GET() {
  if (!(await isFeatureEnabled("packaging_options"))) {
    return NextResponse.json({ error: "Олдсонгүй." }, { status: 404 });
  }
  const options = await getShopPackagingOptions();
  return NextResponse.json(
    { options },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
