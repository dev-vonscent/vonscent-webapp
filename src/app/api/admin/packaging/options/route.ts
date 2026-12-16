import { NextResponse } from "next/server";
import { callRpc } from "@/lib/supabase/rpc";
import { packagingOptionCreateSchema } from "@/lib/validators/packaging";
import { packagingAdminGate } from "@/features/packaging/route";
import {
  optionColumns,
  optionRpcError,
} from "@/features/packaging/option-route";

/**
 * Бэлгийн боолт үүсгэх (0225). Эхний нөөц өгвөл хөдөлгөөнд бичигдэнэ
 * (тоо зөвхөн `packaging_option_move`-оор).
 */
export async function POST(req: Request) {
  const gate = await packagingAdminGate();
  if ("error" in gate) return gate.error;
  const parsed = packagingOptionCreateSchema.safeParse(
    await req.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Талбаруудаа шалгана уу." },
      { status: 400 },
    );
  }
  const { initialQty, ...d } = parsed.data;
  const { data, error } = await gate.supabase
    .from("packaging_options")
    .insert({ ...optionColumns(d), updated_by: gate.staff.id })
    .select("id")
    .single();
  if (error || !data) {
    return NextResponse.json({ error: "Хадгалж чадсангүй." }, { status: 500 });
  }
  const id = (data as { id: string }).id;

  if (initialQty > 0) {
    const res = await callRpc(gate.supabase, "packaging_option_adjust", {
      p_option: id,
      p_delta: initialQty,
      p_note: "Эхний нөөц",
      p_by: gate.staff.id,
    });
    if (res.error) return optionRpcError(res.error.message);
  }
  return NextResponse.json({ ok: true, id });
}
