import "server-only";
import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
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
 * `/api/admin/full-bottles` — туг `full_bottle_pool` → зөвхөн super_admin →
 * service client. Оролцогчдын мөнгө тул operator ч хандахгүй.
 */
export async function fullBottleGate(): Promise<Gate> {
  if (!(await isFeatureEnabled("full_bottle_pool"))) {
    return {
      error: NextResponse.json({ error: "Олдсонгүй." }, { status: 404 }),
    };
  }
  // Middleware-ээс гадна route handler дотор давхар шалгалт (development.md §7.5).
  const staff = await getStaffUser();
  if (!staff || staff.role !== "super_admin") {
    return {
      error: NextResponse.json({ error: "Эрх хүрэхгүй." }, { status: 403 }),
    };
  }
  const supabase = createAdminClient();
  if (!supabase) return { error: NextResponse.json({ demo: true }) };
  return { staff, supabase };
}

const MESSAGES: Record<string, string> = {
  FB_DISABLED: "Бүтэн үнэртний сан хаалттай байна.",
  FB_NOT_FOUND: "Олдсонгүй.",
  FB_INSUFFICIENT_BALANCE: "Оролцогчийн үлдэгдэл хүрэлцэхгүй байна.",
  FB_INVALID: "Маягтаа шалгана уу.",
  FB_OFFERING_INACTIVE: "Энэ бараа идэвхгүй байна.",
  FB_PARTICIPANT_INACTIVE: "Оролцогч идэвхгүй байна.",
  FB_HOUSE_TAKEN: "Vonscent оролцогч аль хэдийн бүртгэгдсэн байна.",
  FB_VARIANT_NOT_SEALED: "Зөвхөн сайтын бүтэн үнэртэнтэй холбоно.",
  FB_VARIANT_TAKEN: "Энэ сайтын бараа өөр бараатай холбогдсон байна.",
  FB_VARIANT_REQUIRED: "Сайтын бүтэн үнэртнээ сонгоно уу.",
  FB_NO_PRICE:
    "Сайтын бараанд үнэ тавиагүй байна — «Нэмэлт бараа»-наас үнээ оруулна уу.",
  FB_QUEUE_STALE:
    "Дараалал энэ хооронд өөрчлөгдсөн байна. Хуудсаа сэргээгээд дахин оролдоно уу.",
  FB_LINKED_AUTO:
    "Сайтын бараатай холбоотой тул захиалга төлөгдөхөд автоматаар бүртгэгдэнэ.",
};

/** SQL-ийн `FB_*` алдааг монгол мессежтэй хариу болгоно. */
export function fullBottleRpcError(message: string | undefined) {
  const code = Object.keys(MESSAGES).find((k) => message?.includes(k));
  if (!code) {
    Sentry.captureException(
      new Error(`full-bottle rpc: ${message ?? "unknown"}`),
    );
    return NextResponse.json({ error: "Хадгалж чадсангүй." }, { status: 500 });
  }
  const status =
    code === "FB_NOT_FOUND" ? 404 : code === "FB_DISABLED" ? 404 : 409;
  return NextResponse.json({ error: MESSAGES[code] }, { status });
}
