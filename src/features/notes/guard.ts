import "server-only";
import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { getStaffUser } from "@/lib/auth/guard";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * «Нотууд» (0208) route бүрийн шалгалт: туг (хаалттай бол 404), ажилтан,
 * сан. Амжилттай бол service-role client, үгүй бол буцаах хариу.
 */
export async function notesGuard() {
  if (!(await isFeatureEnabled("note_images")))
    return { res: NextResponse.json({ error: "NOT_FOUND" }, { status: 404 }) };
  if (!isSupabaseConfigured)
    return { res: NextResponse.json({ demo: true }) };
  const staff = await getStaffUser();
  if (!staff)
    return { res: NextResponse.json({ error: "FORBIDDEN" }, { status: 403 }) };
  const db = createAdminClient();
  if (!db)
    return { res: NextResponse.json({ error: "NO_DB" }, { status: 500 }) };
  return { db, staff };
}
