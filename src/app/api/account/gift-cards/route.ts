import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { getMyGiftCardSummary } from "@/features/gift-cards/server";

/**
 * Профайлын «Бэлгийн карт» мөрийн төлөв: нийт карт (худалдан авсан +
 * хүлээн авсан) ба илгээгдээгүй (товлосон) карт. `gift_cards` тугийг энд
 * шалгахгүй (0237) — туг хаалттай үед ч карттай хэрэглэгч картаа харна.
 */
export async function GET() {
  const empty = { total: 0, unsent: 0 };
  if (!isSupabaseConfigured) return NextResponse.json(empty);
  const session = await createClient();
  const {
    data: { user },
  } = session ? await session.auth.getUser() : { data: { user: null } };
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  return NextResponse.json(await getMyGiftCardSummary(user.id), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
