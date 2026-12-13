import "server-only";
import { NextResponse } from "next/server";
import { getStaffUser, type StaffUser } from "@/lib/auth/guard";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { createAdminClient } from "@/lib/supabase/admin";

type Gate =
  | { error: NextResponse }
  | {
      staff: StaffUser;
      supabase: NonNullable<ReturnType<typeof createAdminClient>>;
    };

/**
 * `/api/admin/finance/*` — туг `finance_report` → staff → service client.
 * Санхүү нь цалин, ашгийг харуулдаг тул бичилтийг super_admin-д л (уншихыг
 * хуудас өөрөө шалгана).
 */
export async function financeAdminGate({
  superAdmin = true,
} = {}): Promise<Gate> {
  if (!(await isFeatureEnabled("finance_report"))) {
    return {
      error: NextResponse.json({ error: "Олдсонгүй." }, { status: 404 }),
    };
  }
  const staff = await getStaffUser();
  if (!staff || (superAdmin && staff.role !== "super_admin")) {
    return {
      error: NextResponse.json({ error: "Эрх хүрэхгүй." }, { status: 403 }),
    };
  }
  const supabase = createAdminClient();
  if (!supabase) {
    return { error: NextResponse.json({ demo: true }) };
  }
  return { staff, supabase };
}

/** SQL-ийн алдааны кодыг хэрэглэгчийн мессеж болгоно. */
export function financeRpcError(message: string | undefined, fallback: string) {
  const m = message ?? "";
  const text = m.includes("PURCHASE_DATE_CLOSED")
    ? "Өнгөрсөн сарын огноо оруулах боломжгүй — энэ сарынхыг сонгоно уу."
    : m.includes("PURCHASE_DATE_FUTURE")
      ? "Ирээдүйн огноо оруулах боломжгүй."
      : m.includes("RESERVED_FLOOR")
        ? "Үлдэгдэл захиалгад түгжигдсэн хэмжээнээс бага байж болохгүй."
        : m.includes("NOT_FOUND")
          ? "Олдсонгүй."
          : fallback;
  const status = m.includes("NOT_FOUND") ? 404 : text === fallback ? 500 : 400;
  return NextResponse.json({ error: text }, { status });
}
