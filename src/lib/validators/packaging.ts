import { z } from "zod";
import { PACKAGING_MATERIAL_KINDS } from "@/lib/constants";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);
/** Мөнгөн дүн — integer ₮. */
const money = z.number().int().min(0).max(10_000_000);
const qty = z.number().int().min(1).max(1_000_000);

/** Боолтын материал үүсгэх (0225 `packaging_materials`). */
export const packagingMaterialCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    kind: z.enum(PACKAGING_MATERIAL_KINDS),
    /** Нэгж өртөг — эхний нөөцтэй хамт бол худалдан авалт болж бичигдэнэ. */
    unitCost: money,
    /**
     * Хуучин «санал үнэ» (0225 `price`) — UI-аас хасагдсан, үнэ нь зөвхөн
     * боолтын сонголт дээр (0226). Багана expand-only тул 0 хэвээр.
     */
    price: money.default(0),
    lowThreshold: z.number().int().min(0).max(1_000_000).default(5),
    /** Эхний нөөц; 0 = дараа нь нэмнэ. */
    initialQty: z.number().int().min(0).max(1_000_000).default(0),
    note: z.string().trim().max(300).default(""),
  })
  .strict();

export type PackagingMaterialCreateInput = z.infer<
  typeof packagingMaterialCreateSchema
>;

/**
 * Тохиргоо засах. Нэгж өртгийг гараар засах нь худалдан авалтгүй үед
 * (анхны утга буруу) — дараагийн худалдан авалт дунджийг үүнээс тооцно.
 */
export const packagingMaterialUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    kind: z.enum(PACKAGING_MATERIAL_KINDS).optional(),
    unitCost: money.optional(),
    price: money.optional(),
    lowThreshold: z.number().int().min(0).max(1_000_000).optional(),
    isActive: z.boolean().optional(),
    note: z.string().trim().max(300).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0);

/**
 * Нөөц нэмэх / хасах. `add` + нэгж өртөг = худалдан авалт (дундаж өртөг
 * шинэчлэгдэнэ); `remove` = гэмтсэн, алга болсон г.м. (шалтгаан заавал).
 */
export const packagingStockSchema = z.discriminatedUnion("mode", [
  z
    .object({
      mode: z.literal("add"),
      qty,
      unitCost: money.nullable(),
      /** УБ огноо; null = өнөөдөр. Зөвхөн нээлттэй сар (0153). */
      purchasedOn: day.nullable(),
      note: z.string().trim().max(200).default(""),
    })
    .strict(),
  z
    .object({
      mode: z.literal("remove"),
      qty,
      note: z.string().trim().min(1).max(200),
    })
    .strict(),
]);

export type PackagingStockInput = z.infer<typeof packagingStockSchema>;

/**
 * Боолтын сонголт (0226). Үнэ заавал — маягт хоосон үед материалынхаа
 * нэмэгдэх үнийн нийлбэрээр бөглөнө (клиент талд).
 */
export const packagingOptionSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    description: z.string().trim().max(300).default(""),
    imageUrl: z.string().url().max(500).nullable().default(null),
    price: money,
    isSeasonal: z.boolean().default(false),
    visibleFrom: day.nullable().default(null),
    visibleTo: day.nullable().default(null),
    isActive: z.boolean().default(true),
    sort: z.number().int().min(-1000).max(1000).default(0),
    materials: z
      .array(
        z
          .object({
            materialId: z.string().uuid(),
            qty: z.number().int().min(1).max(20),
          })
          .strict(),
      )
      .min(1, "Ядаж нэг материал сонгоно уу")
      .max(10)
      .refine(
        (rows) => new Set(rows.map((r) => r.materialId)).size === rows.length,
        "Нэг материал хоёр удаа орсон байна",
      ),
  })
  .strict()
  .refine(
    (v) => !v.visibleFrom || !v.visibleTo || v.visibleTo >= v.visibleFrom,
    { message: "Дуусах өдөр эхлэхээс өмнө байна", path: ["visibleTo"] },
  );

export type PackagingOptionInput = z.infer<typeof packagingOptionSchema>;
