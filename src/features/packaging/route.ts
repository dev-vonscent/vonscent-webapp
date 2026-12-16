import "server-only";
import { NextResponse } from "next/server";
import { getStaffUser } from "@/lib/auth/guard";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * `/api/admin/packaging/*` — туг `packaging_options` → staff → service client.
 * Middleware-ээс гадна route handler дотор давхар шалгалт (development.md §7.5).
 */
export async function packagingAdminGate() {
  if (!(await isFeatureEnabled("packaging_options"))) {
    return {
      error: NextResponse.json({ error: "Олдсонгүй." }, { status: 404 }),
    } as const;
  }
  const staff = await getStaffUser();
  if (!staff) {
    return {
      error: NextResponse.json({ error: "Эрх хүрэхгүй." }, { status: 403 }),
    } as const;
  }
  const supabase = createAdminClient();
  if (!supabase) {
    return { error: NextResponse.json({ demo: true }) } as const;
  }
  return { staff, supabase } as const;
}
