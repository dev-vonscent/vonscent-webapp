import { NextResponse } from "next/server";
import { z } from "zod";
import { callRpc } from "@/lib/supabase/rpc";
import { packagingAdminGate } from "@/features/packaging/route";
import { optionRpcError } from "@/features/packaging/option-route";

/**
 * Хуулбарлах (0226 `packaging_option_duplicate`): ижил жор, үнэ, зурагтай
 * идэвхгүй шинэ хувилбар — Christmas 2025 → Christmas 2026.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const gate = await packagingAdminGate();
  if ("error" in gate) return gate.error;
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Буруу хүсэлт." }, { status: 400 });
  }
  const { data, error } = await callRpc<string>(
    gate.supabase,
    "packaging_option_duplicate",
    { p_id: id, p_by: gate.staff.id },
  );
  if (error || !data) return optionRpcError(error?.message);
  return NextResponse.json({ ok: true, id: data });
}
