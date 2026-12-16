import { z } from "zod";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);
/** Мөнгөн дүн — integer ₮. */
const money = z.number().int().min(0).max(10_000_000);
const count = z.number().int().min(0).max(1_000_000);

/**
 * Бэлгийн боолт үүсгэх / засах (0225). Нэгж өртөг, зарах үнийг админ гараар
 * бичнэ. Нөөцийн тоо энд өөрчлөгдөхгүй — `/stock`-оор (хөдөлгөөнтэй);
 * зөвхөн үүсгэхэд `initialQty`.
 */
const optionFields = {
  name: z.string().trim().min(1).max(60),
  imageUrl: z.string().url().max(500).nullable().default(null),
  price: money,
  unitCost: money,
  lowThreshold: count.default(5),
  isSeasonal: z.boolean().default(false),
  visibleFrom: day.nullable().default(null),
  visibleTo: day.nullable().default(null),
  isActive: z.boolean().default(true),
  sort: z.number().int().min(-1000).max(1000).default(0),
};

const visibleRange = {
  check: (v: { visibleFrom: string | null; visibleTo: string | null }) =>
    !v.visibleFrom || !v.visibleTo || v.visibleTo >= v.visibleFrom,
  message: { message: "Дуусах өдөр эхлэхээс өмнө байна", path: ["visibleTo"] },
};

export const packagingOptionCreateSchema = z
  .object({ ...optionFields, initialQty: count.default(0) })
  .strict()
  .refine(visibleRange.check, visibleRange.message);

export const packagingOptionUpdateSchema = z
  .object(optionFields)
  .strict()
  .refine(visibleRange.check, visibleRange.message);

export type PackagingOptionCreateInput = z.infer<
  typeof packagingOptionCreateSchema
>;
export type PackagingOptionUpdateInput = z.infer<
  typeof packagingOptionUpdateSchema
>;

/** Нөөц нэмэх / хасах. Хасалтад шалтгаан заавал (гэмтсэн, алга болсон г.м.). */
export const packagingStockSchema = z.discriminatedUnion("mode", [
  z
    .object({
      mode: z.literal("add"),
      qty: z.number().int().min(1).max(1_000_000),
      note: z.string().trim().max(200).default(""),
    })
    .strict(),
  z
    .object({
      mode: z.literal("remove"),
      qty: z.number().int().min(1).max(1_000_000),
      note: z.string().trim().min(1).max(200),
    })
    .strict(),
]);

export type PackagingStockInput = z.infer<typeof packagingStockSchema>;
