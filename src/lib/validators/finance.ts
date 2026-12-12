import { z } from "zod";
import { EXPENSE_CATEGORIES } from "@/features/finance/lib/report";

const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/u);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);
/** Мөнгөн дүн — integer ₮. */
const money = z.number().int().min(0).max(1_000_000_000);

/**
 * Гараар оруулах зардал (0218 `finance_expenses`). `monthTo` null = сар бүр
 * давтагдана (Vercel, домэйн г.м.).
 */
export const financeExpenseSchema = z
  .object({
    category: z.enum(EXPENSE_CATEGORIES),
    label: z.string().trim().min(1).max(120),
    amount: money,
    monthFrom: monthKey,
    monthTo: monthKey.nullable(),
    note: z.string().trim().max(300).default(""),
  })
  .strict()
  .refine((v) => v.monthTo === null || v.monthTo >= v.monthFrom, {
    message: "Дуусах сар эхлэхээс өмнө байна.",
    path: ["monthTo"],
  });

export type FinanceExpenseInput = z.infer<typeof financeExpenseSchema>;

/** Материалын тохиргоо — нэр, нэгжийн өртөг, сэрэмжлүүлэх доод тоо. */
export const materialUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    unitCost: z.number().min(0).max(10_000_000).optional(),
    lowThreshold: z.number().int().min(0).max(1_000_000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const materialPurchaseSchema = z
  .object({
    qty: z.number().int().min(1).max(1_000_000),
    unitCost: money,
    /** УБ огноо; null = өнөөдөр. Зөвхөн нээлттэй сар (0153). */
    purchasedOn: day.nullable(),
    note: z.string().trim().max(120).default(""),
  })
  .strict();

export const materialCountSchema = z
  .object({
    count: z.number().int().min(0).max(1_000_000),
    note: z.string().trim().max(120).default(""),
  })
  .strict();

/** Үнэртний тооллого (слайд 24). Аль нэгийг нь заавал. */
export const productCostSchema = z
  .object({
    productId: z.string().uuid(),
    onHandMl: z.number().int().min(0).max(1_000_000).nullable(),
    /** 1ml-ийн өртөг, ₮ (бутархай байж болно). */
    costMl: z.number().min(0).max(10_000_000).nullable(),
  })
  .strict()
  .refine((v) => v.onHandMl !== null || v.costMl !== null, {
    message: "Үлдэгдэл эсвэл өртгийн аль нэгийг оруулна уу.",
  });

/** Сав / нэмэлт барааны үндсэн нэгжийн өртөг. */
export const unitCostSchema = z
  .object({
    target: z.enum(["vial", "extra"]),
    id: z.string().uuid(),
    unitCost: z.number().min(0).max(100_000_000).nullable(),
  })
  .strict();

/**
 * Захиалгын санхүүгийн тэмдэглэгээ (слайд 13, 15): courier-ийн зардал
 * (null = анхдагч), буцаалтын хүсэлт, дахин хүргэлтийн тоо.
 */
export const orderFinanceSchema = z
  .object({
    deliveryCost: money.nullable().optional(),
    returnRequested: z.boolean().optional(),
    redeliveryCount: z.number().int().min(0).max(20).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "Өөрчлөлт алга." });
