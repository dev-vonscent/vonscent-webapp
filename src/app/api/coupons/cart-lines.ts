import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { callRpc } from "@/lib/supabase/rpc";
import { isFeatureEnabled } from "@/lib/feature-flags";
import {
  collectionOrderSchema,
  orderItemSchema,
} from "@/lib/validators/order";
import { priceCollectionLines, priceLines } from "@/features/checkout/api";

/**
 * Купоны урьдчилсан шалгалтын сагс (0238): захиалгын хүсэлттэй ижил мөрүүд —
 * үнэ биш, зөвхөн хувилбар, тоо ширхэг. Туг `coupon_sealed_exclusion`
 * асаалттай үед сервер үнийг өөрөө бодно (`/api/orders`-ийн `priceLines`,
 * `priceCollectionLines`, нэмэлт бараа сангаас), клиентийн `subtotal`-д
 * итгэхгүй. Эцсийн дүнг `place_order` ижил дүрмээр дахин бодно.
 */
export const couponCartSchema = z
  .object({
    items: z.array(orderItemSchema).max(100).default([]),
    collections: z.array(collectionOrderSchema).max(50).default([]),
    extras: z
      .array(
        z.object({
          extraVariantId: z.string().uuid(),
          qty: z.number().int().min(1).max(99),
        }),
      )
      .max(100)
      .default([]),
  })
  .optional();

export type CouponCart = z.infer<typeof couponCartSchema>;

export interface CouponCartTotals {
  /** Купон бодох барааны дүн — туг асаалттай бол серверийн үнээр. */
  subtotal: number;
  /** Купонд хамрагдахгүй (бүтэн сав) мөрүүдийн дүн. */
  excluded: number;
  /** Хамрагдахгүй хувилбарууд — клиент хөнгөлөлтийг шууд бодоход. */
  variantIds: string[];
}

/**
 * Туг асаалттай үед `cart`-гүй ирсэн хуучин клиент (deploy-оос өмнө нээсэн
 * таб): сагсанд бүтэн сав байгаа эсэхийг сервер мэдэхгүй тул хөнгөлөлтийг
 * таамгаар бодохгүй — сагсаа дахин ачаалуулна.
 */
export const CART_REQUIRED = "CART_REQUIRED" as const;
export const CART_REQUIRED_MESSAGE =
  "Сагсны мэдээлэл шинэчлэгдсэн. Хуудсаа дахин ачаалаад купоноо дахин оруулна уу.";

/**
 * Купон бодох дүн. Туг хаалттай үед өмнөх шигээ клиентийн `subtotal`
 * (хамрагдахгүй дүн 0) — `cart` ирсэн эсэхээс үл хамаарна. Туг асаалттай ч
 * `cart` ирээгүй → `CART_REQUIRED`. Алдаа → null (route 500 буцаана).
 */
export async function couponCartTotals(
  supabase: SupabaseClient,
  clientSubtotal: number,
  cart: CouponCart,
): Promise<CouponCartTotals | typeof CART_REQUIRED | null> {
  if (!(await isFeatureEnabled("coupon_sealed_exclusion"))) {
    return { subtotal: clientSubtotal, excluded: 0, variantIds: [] };
  }
  if (!cart) return CART_REQUIRED;
  const [items, bundles, extras] = await Promise.all([
    priceLines(cart.items),
    priceCollectionLines(cart.collections),
    cart.extras.length === 0
      ? Promise.resolve({
          data: { total: 0, amount: 0, variant_ids: [] as string[] },
          error: null,
        })
      : callRpc<{ total: number; amount: number; variant_ids: string[] }>(
          supabase,
          "coupon_excluded_extras",
          {
            p_extras: cart.extras.map((e) => ({
              extra_variant_id: e.extraVariantId,
              qty: e.qty,
            })),
          },
        ),
  ]);
  if (extras.error || !extras.data) return null;
  // Худалдаанаас гарсан мөр (missing) дүнд орохгүй — `/api/orders` тэр
  // захиалгыг ITEMS_UNAVAILABLE-аар зогсооно.
  const goods = [...items.lines, ...bundles.lines].reduce(
    (sum, l) => sum + l.lineTotal,
    0,
  );
  return {
    subtotal: goods + (extras.data.total ?? 0),
    excluded: extras.data.amount ?? 0,
    variantIds: extras.data.variant_ids ?? [],
  };
}
