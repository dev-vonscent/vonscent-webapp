import { NextResponse } from "next/server";
import { callRpc } from "@/lib/supabase/rpc";
import { packagingOptionSchema } from "@/lib/validators/packaging";
import { packagingAdminGate } from "@/features/packaging/route";
import {
  optionPayload,
  optionRpcError,
} from "@/features/packaging/option-route";

/** Боолтын сонголт үүсгэх (0226 `packaging_option_save`). */
export async function POST(req: Request) {
  const gate = await packagingAdminGate();
  if ("error" in gate) return gate.error;
  const parsed = packagingOptionSchema.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Талбаруудаа шалгана уу." },
      { status: 400 },
    );
  }
  const { data, error } = await callRpc<string>(
    gate.supabase,
    "packaging_option_save",
    { p_id: null, p: optionPayload(parsed.data), p_by: gate.staff.id },
  );
  if (error || !data) return optionRpcError(error?.message);
  return NextResponse.json({ ok: true, id: data });
}
