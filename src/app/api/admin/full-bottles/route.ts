import { NextResponse } from "next/server";
import { callRpc } from "@/lib/supabase/rpc";
import { fbActionSchema, type FbAction } from "@/lib/validators/full-bottle";
import {
  fullBottleGate,
  fullBottleRpcError,
} from "@/features/full-bottle/route";

/** Zod-оор шалгасан үйлдлийг SQL RPC-ийн нэр, аргумент болгоно. */
function rpcFor(a: FbAction, by: string): [string, Record<string, unknown>] {
  switch (a.action) {
    case "participant.save":
      return [
        "fb_participant_save",
        {
          p: {
            id: a.id,
            name: a.name,
            phone: a.phone,
            note: a.note,
            is_house: a.isHouse,
            auto_reinvest: a.autoReinvest,
            is_active: a.isActive,
          },
          p_by: by,
        },
      ];
    case "offering.save":
      return [
        "fb_offering_save",
        {
          p: {
            id: a.id,
            name: a.name,
            size_ml: a.sizeMl,
            price: a.price,
            profit_bp: a.profitBp,
            lead_days_min: a.leadDaysMin,
            lead_days_max: a.leadDaysMax,
            proposed_by: a.proposedBy,
            extra_variant_id: a.extraVariantId,
            is_active: a.isActive,
            sort: a.sort,
          },
          p_by: by,
        },
      ];
    case "money":
      return [
        "fb_money",
        {
          p_participant: a.participantId,
          p_kind: a.kind,
          p_amount: a.amount,
          p_note: a.note,
          p_by: by,
        },
      ];
    case "join":
      return [
        "fb_join",
        {
          p_participant: a.participantId,
          p_offering: a.offeringId,
          p_qty: a.qty,
          p_by: by,
        },
      ];
    case "positions":
      return ["fb_positions_update", { p_ids: a.ids, p_action: a.op, p_by: by }];
    case "sale":
      return [
        "fb_record_manual_sale",
        {
          p_offering: a.offeringId,
          p_qty: a.qty,
          p_sold_price: a.soldPrice,
          p_note: a.note,
          p_by: by,
        },
      ];
    case "sync":
      return ["fb_sync_paid_orders", {}];
  }
}

/**
 * Бүтэн үнэртний сангийн бүх бичилт (0243): оролцогч, бараа, мөнгө, дараалал,
 * гараар борлуулалт, захиалгатай тулгах. Санхүүгийн тайлан, дэлгүүрийн кэшэд
 * нөлөөгүй тул revalidate хийхгүй — админ хуудас `force-dynamic`.
 */
export async function POST(req: Request) {
  // Туг эхэлж: хаалттай үед ямар ч бие 404 (e2e/full-bottle-pool-flag).
  const gate = await fullBottleGate();
  if ("error" in gate) return gate.error;
  const parsed = fbActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Маягтаа шалгана уу.", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const [fn, args] = rpcFor(parsed.data, gate.staff.id);
  const { data, error } = await callRpc<unknown>(gate.supabase, fn, args);
  if (error) return fullBottleRpcError(error.message);
  return NextResponse.json({ ok: true, result: data });
}
