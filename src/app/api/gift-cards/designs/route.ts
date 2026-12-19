import { NextResponse } from "next/server";
import { z } from "zod";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getGiftCardDesigns } from "@/features/gift-cards/server";

const querySchema = z.object({
  ids: z
    .array(z.string().regex(/^[a-z0-9-]{2,40}$/u))
    .min(1)
    .max(50),
});

/**
 * GET /api/gift-cards/designs?ids=a,b — идэвхтэй загварууд id-гаар.
 * Хүслийн жагсаалтын хуудас (0234) уншина; идэвхгүй болсон нь буцахгүй.
 * Туг `gift_cards` хаалттай бол 404.
 */
export async function GET(req: Request) {
  if (!(await isFeatureEnabled("gift_cards"))) {
    return NextResponse.json({ error: "FEATURE_DISABLED" }, { status: 404 });
  }
  const raw = new URL(req.url).searchParams.get("ids") ?? "";
  const parsed = querySchema.safeParse({ ids: raw.split(",").filter(Boolean) });
  if (!parsed.success) {
    return NextResponse.json({ error: "VALIDATION" }, { status: 400 });
  }
  const wanted = new Set(parsed.data.ids);
  const items = (await getGiftCardDesigns()).filter((d) => wanted.has(d.id));
  return NextResponse.json({ items });
}
