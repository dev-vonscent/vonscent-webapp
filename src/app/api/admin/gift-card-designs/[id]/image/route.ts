import { NextResponse } from "next/server";
import { uploadImage } from "@/lib/storage/storage";
import { imageUploadFailure } from "@/lib/storage/report";
import { giftCardsAdminGate } from "@/features/gift-cards/admin-api";
import { DESIGN_IMAGE, designImagePath } from "@/features/gift-cards/design-image";
import { processDesignImage } from "@/features/gift-cards/design-image-server";

/**
 * POST /api/admin/gift-card-designs/<id>/image — загварын нүүрний дэвсгэр
 * зураг байршуулах (multipart `file`). Зөвхөн ажилтан (`giftCardsAdminGate`:
 * gift_cards туг + staff). JPG/PNG/WebP, ≤4MB, 1200:756 харьцаа — server
 * тайрч/багасгаад `gift-card-designs/<id>/<sha16>.jpg`-д хадгална.
 *
 * Санд бичихгүй: буцсан `url`-ийг editor preview-д харуулж, «Хадгалах»
 * дарахад PATCH (`../route.ts`) `image_path`-д бичнэ.
 */
async function handle(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const gate = await giftCardsAdminGate();
  if ("error" in gate) return gate.error;
  const { id } = await params;
  if (!/^[a-z0-9-]{2,40}$/u.test(id)) {
    return NextResponse.json({ error: "Буруу хүсэлт." }, { status: 400 });
  }
  const { data: design } = await gate.supabase
    .from("gift_card_designs")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (!design) {
    return NextResponse.json({ error: "Загвар олдсонгүй." }, { status: 404 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Файл ирсэнгүй." }, { status: 400 });
  }
  if (!DESIGN_IMAGE.types.includes(file.type)) {
    return NextResponse.json(
      { error: "Зөвхөн JPG / PNG / WebP зураг." },
      { status: 400 },
    );
  }
  if (file.size > DESIGN_IMAGE.maxBytes) {
    return NextResponse.json(
      { error: `${Math.round(DESIGN_IMAGE.maxBytes / 1024 / 1024)}MB-аас том байна.` },
      { status: 400 },
    );
  }

  const image = await processDesignImage(await file.arrayBuffer());
  if (!image.ok) {
    return NextResponse.json({ error: image.message }, { status: 400 });
  }
  const result = await uploadImage(
    designImagePath(id, image.version),
    image.data,
    "image/jpeg",
  );
  if (!result) {
    return NextResponse.json({ error: "Хадгалж чадсангүй." }, { status: 500 });
  }
  return NextResponse.json({
    url: result.url,
    path: result.path,
    width: image.width,
    height: image.height,
  });
}

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    return await handle(req, ctx);
  } catch (err) {
    return imageUploadFailure(err);
  }
}
