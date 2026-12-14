import "server-only";
import { NextResponse } from "next/server";
import type { PackagingOptionInput } from "@/lib/validators/packaging";

/** Zod-оор шалгасан маягтыг `packaging_option_save`-ийн payload болгоно. */
export function optionPayload(d: PackagingOptionInput) {
  return {
    name: d.name,
    description: d.description,
    imageUrl: d.imageUrl,
    price: d.price,
    isSeasonal: d.isSeasonal,
    visibleFrom: d.visibleFrom,
    visibleTo: d.visibleTo,
    isActive: d.isActive,
    sort: d.sort,
    materials: d.materials,
  };
}

/** Сонголтын RPC-ийн алдааг монгол мессежтэй хариу болгоно. */
export function optionRpcError(message: string | undefined) {
  const m = message ?? "";
  const known: [string, string, number][] = [
    [
      "OPTION_LOCKED",
      "Энэ баярын боолт захиалгад орсон тул нэр, үнэ, тайлбар, зураг, материалыг засах боломжгүй. «Хуулбарлах»-аар шинэ хувилбар үүсгэнэ үү.",
      409,
    ],
    [
      "OPTION_USED",
      "Захиалгад орсон боолтыг устгах боломжгүй — идэвхгүй болгоно уу.",
      409,
    ],
    ["OPTION_NO_MATERIALS", "Ядаж нэг материал сонгоно уу.", 400],
    ["OPTION_DUPLICATE_MATERIAL", "Нэг материал хоёр удаа орсон байна.", 400],
    ["NOT_FOUND", "Олдсонгүй.", 404],
    // material_id FK — сонгосон материал устсан.
    ["foreign key", "Сонгосон материал олдсонгүй. Хуудсаа сэргээнэ үү.", 409],
  ];
  const hit = known.find(([code]) => m.includes(code));
  if (!hit) {
    return NextResponse.json({ error: "Хадгалж чадсангүй." }, { status: 500 });
  }
  return NextResponse.json({ error: hit[1] }, { status: hit[2] });
}
