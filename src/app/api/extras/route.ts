import { NextResponse } from "next/server";
import { z } from "zod";
import { getGiftOffers, getShopExtra } from "@/features/extras/api";
import { isFeatureEnabled } from "@/lib/feature-flags";

const slugSchema = z.string().trim().min(1).max(200);

/**
 *   /api/extras?slug=<slug> → нэг бараа хувилбартайгаа (картын «Сагсанд
 *                             нэмэх» цонх)
 *   /api/extras?gifts=1     → бэлгийн сав хувилбартайгаа (төлбөрийн хуудасны
 *                             «Бэлгийн боодол»)
 * Туг хаалттай бол 404.
 */
export async function GET(req: Request) {
  if (!(await isFeatureEnabled("extras_shop"))) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const url = new URL(req.url);
  if (url.searchParams.get("gifts") === "1") {
    return NextResponse.json(
      { gifts: await getGiftOffers({ live: true }) },
      { headers: { "Cache-Control": "public, max-age=60" } },
    );
  }

  const rawSlug = url.searchParams.get("slug");
  if (rawSlug !== null) {
    const slug = slugSchema.safeParse(rawSlug);
    if (!slug.success) {
      return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
    }
    const extra = await getShopExtra(slug.data);
    if (!extra) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    return NextResponse.json({ extra });
  }

  return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
}
