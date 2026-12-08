import { z } from "zod";

/**
 * Нотын толь (0208) — админ → Нотууд. Нэр нь барааны нотын массив дахь
 * нэртэй яг таарах ёстой тул зөвхөн trim (зай нэгтгэвэл «A  B» гэх мэт нэр
 * хэзээ ч олдохгүй).
 */
export const NOTE_NAME_MAX = 80;

export const noteNameSchema = z.string().trim().min(1).max(NOTE_NAME_MAX);

/** Нэр солих / өөр нот руу нэгтгэх. */
export const noteRenameSchema = z
  .object({
    from: noteNameSchema,
    // Шинэ нэр: дотор талын давхар зайг нэг болгоно.
    to: noteNameSchema.transform((s) => s.replace(/\s+/g, " ")),
  })
  .refine((v) => v.from !== v.to, {
    message: "Шинэ нэр хуучинтайгаа ижил байна.",
    path: ["to"],
  });

/** Аль ч бараанд ороогүй нотыг толь дээрээс устгах. */
export const noteDeleteSchema = z.object({ name: noteNameSchema });
