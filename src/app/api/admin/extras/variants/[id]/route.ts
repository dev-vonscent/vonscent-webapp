import { NextResponse } from "next/server";
import { z } from "zod";
import { revalidatePublic } from "@/lib/cache";
import { callRpc } from "@/lib/supabase/rpc";
import {
  extrasAdminGate,
  extrasRpcError,
} from "@/features/extras/admin-route";

/**
 * Хадгалсан хувилбарыг хасах (0229). Түүхгүй бол бүрмөсөн устгана, түүхтэй
 * бол нуугдаж үлдэгдэл нь 0 болно — аль нь болсныг `deleted`-ээр буцаана.
 */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const gate = await extrasAdminGate();
  if ("error" in gate) return gate.error;

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Буруу хүсэлт." }, { status: 400 });
  }
  const { data, error } = await callRpc<{ deleted: boolean }>(
    gate.supabase,
    "extras_variant_remove",
    { p_variant: id, p_by: gate.staff.id },
  );
  if (error || !data)
    return extrasRpcError(error?.message, "Хувилбар хасаж чадсангүй.");
  revalidatePublic();
  return NextResponse.json({ ok: true, deleted: data.deleted });
}
