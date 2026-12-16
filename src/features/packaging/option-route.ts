import "server-only";
import { NextResponse } from "next/server";
import type { PackagingOptionUpdateInput } from "@/lib/validators/packaging";

/** Zod-оор шалгасан маягтыг `packaging_options`-ийн багана болгоно. */
export function optionColumns(d: PackagingOptionUpdateInput) {
  return {
    name: d.name,
    image_url: d.imageUrl,
    price: d.price,
    unit_cost: d.unitCost,
    low_threshold: d.lowThreshold,
    is_seasonal: d.isSeasonal,
    visible_from: d.visibleFrom,
    visible_to: d.visibleTo,
    is_active: d.isActive,
    sort: d.sort,
  };
}

/** RPC-ийн алдааг монгол мессежтэй хариу болгоно. */
export function optionRpcError(message: string | undefined) {
  const m = message ?? "";
  const known: [string, string, number][] = [
    [
      "OPTION_USED",
      "Захиалгад орсон боолтыг устгах боломжгүй — идэвхгүй болгоно уу.",
      409,
    ],
    ["NOT_FOUND", "Олдсонгүй.", 404],
  ];
  const hit = known.find(([code]) => m.includes(code));
  if (!hit) {
    return NextResponse.json({ error: "Хадгалж чадсангүй." }, { status: 500 });
  }
  return NextResponse.json({ error: hit[1] }, { status: hit[2] });
}
