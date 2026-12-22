import { NextResponse } from "next/server";
import { revalidatePublic } from "@/lib/cache";
import { STORAGE_BUCKET, storagePath } from "@/lib/storage/storage";
import { giftCardDesignSchema } from "@/lib/validators/gift-card";
import { giftCardsAdminGate } from "@/features/gift-cards/admin-api";
import { isDesignImagePath } from "@/features/gift-cards/design-image";

/**
 * Админ: загвар засах (нэр, гарчиг, мэндчилгээ, нүүр/ар дэвсгэр зураг, overlay
 * элемент бүрийн өнгө (HEX — Zod), идэвх,
 * эрэмбэ). Шинэ загвар нэмэх нь migration/seed; устгах нь доорх DELETE.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const gate = await giftCardsAdminGate();
  if ("error" in gate) return gate.error;
  const { id } = await params;
  if (!/^[a-z0-9-]{2,40}$/u.test(id)) {
    return NextResponse.json({ error: "Буруу хүсэлт." }, { status: 400 });
  }
  const parsed = giftCardDesignSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Буруу хүсэлт." },
      { status: 400 },
    );
  }
  const v = parsed.data;
  // Зөвхөн энэ загварын тухайн талын upload (`/image?side=…`), нүүрэнд
  // хуучин `gift-cards/` ч — өөр хавтсын (бараа, баннер) эсвэл нөгөө талын
  // зургийг картын дэвсгэр болгохгүй.
  const imagePath = v.imageUrl ? storagePath(v.imageUrl) : null;
  const backImagePath = v.backImageUrl ? storagePath(v.backImageUrl) : null;
  if (
    (v.imageUrl && (!imagePath || !isDesignImagePath(id, "front", imagePath))) ||
    (v.backImageUrl &&
      (!backImagePath || !isDesignImagePath(id, "back", backImagePath)))
  ) {
    return NextResponse.json(
      { error: "Зургийг энэ хуудаснаас байршуулна уу." },
      { status: 400 },
    );
  }
  const { data, error } = await gate.supabase
    .from("gift_card_designs")
    .update({
      title: v.title,
      heading: v.heading,
      default_message: v.defaultMessage || null,
      image_path: imagePath,
      // Орхивол (хуучин client) хөндөхгүй.
      ...(v.backImageUrl !== undefined && { back_image_path: backImagePath }),
      // Хуучин өнгө, overlay өнгө — орхисон бол хөндөхгүй.
      ...(v.bgColor !== undefined && { bg_color: v.bgColor }),
      ...(v.textColor !== undefined && { text_color: v.textColor }),
      ...(v.mutedColor !== undefined && { muted_color: v.mutedColor }),
      ...(v.accentColor !== undefined && { accent_color: v.accentColor }),
      ...(v.overlayColors !== undefined && { overlay_colors: v.overlayColors }),
      sort_order: v.sortOrder,
      is_active: v.isActive,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("id");
  if (error) {
    return NextResponse.json({ error: "Хадгалахад алдаа гарлаа." }, { status: 500 });
  }
  if (!(data as unknown[] | null)?.length) {
    return NextResponse.json({ error: "Загвар олдсонгүй." }, { status: 404 });
  }
  revalidatePublic();
  return NextResponse.json({ ok: true });
}

/**
 * Админ: загвар устгах. Энэ загвараар үүссэн карт байвал (FK, хуучин карт
 * өөрийн загвараараа зурагдах ёстой) устгахгүй — 409, оронд нь «Нуух».
 * Устгасны дараа `gift-card-designs/<id>/` доорх upload-уудыг цэвэрлэнэ
 * (best-effort; бүтэлгүйтвэл зөвхөн storage-д өнчин файл үлдэнэ).
 */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const gate = await giftCardsAdminGate();
  if ("error" in gate) return gate.error;
  const { id } = await params;
  if (!/^[a-z0-9-]{2,40}$/u.test(id)) {
    return NextResponse.json({ error: "Буруу хүсэлт." }, { status: 400 });
  }
  const { count, error: countError } = await gate.supabase
    .from("gift_cards")
    .select("id", { count: "exact", head: true })
    .eq("design_id", id);
  if (countError) {
    return NextResponse.json({ error: "Устгахад алдаа гарлаа." }, { status: 500 });
  }
  if (count) {
    return NextResponse.json(
      {
        error: `Энэ загвараар ${count} карт үүссэн тул устгах боломжгүй. Оронд нь «Хэрэглэгчид харагдана»-г унтрааж нууна уу.`,
      },
      { status: 409 },
    );
  }
  const { data, error } = await gate.supabase
    .from("gift_card_designs")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) {
    // Шалгалт ба устгалын хооронд карт үүссэн (FK 23503).
    const status = error.code === "23503" ? 409 : 500;
    return NextResponse.json(
      {
        error:
          status === 409
            ? "Энэ загвараар карт үүссэн тул устгах боломжгүй."
            : "Устгахад алдаа гарлаа.",
      },
      { status },
    );
  }
  if (!(data as unknown[] | null)?.length) {
    return NextResponse.json({ error: "Загвар олдсонгүй." }, { status: 404 });
  }
  const folder = `gift-card-designs/${id}`;
  const bucket = gate.supabase.storage.from(STORAGE_BUCKET);
  const { data: files } = await bucket.list(folder, { limit: 1000 });
  if (files?.length) {
    await bucket.remove(files.map((f) => `${folder}/${f.name}`));
  }
  revalidatePublic();
  return NextResponse.json({ ok: true });
}
