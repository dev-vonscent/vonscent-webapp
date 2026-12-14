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

/** SQL-ийн алдааг монгол мессежтэй хариу болгоно. */
export function packagingRpcError(message: string | undefined) {
  const m = message ?? "";
  const text = m.includes("PURCHASE_DATE_CLOSED")
    ? "Өнгөрсөн сарын огноо оруулах боломжгүй — энэ сарынхыг сонгоно уу."
    : m.includes("PURCHASE_DATE_FUTURE")
      ? "Ирээдүйн огноо оруулах боломжгүй."
      : m.includes("NOT_FOUND")
        ? "Олдсонгүй."
        : null;
  if (!text) {
    return NextResponse.json({ error: "Хадгалж чадсангүй." }, { status: 500 });
  }
  return NextResponse.json(
    { error: text },
    { status: m.includes("NOT_FOUND") ? 404 : 400 },
  );
}
