import "server-only";
import { getStaffUser } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  AddressRow,
  GiftCardStatus,
  SpinPrizeKind,
  SpinTier,
  SpinType,
} from "@/db/types";
import type { ReviewStatus, ReviewRejectReason } from "@/lib/constants";
import type { SummaryItem } from "@/features/admin/lib/customer-summary";

/**
 * Админы хэрэглэгчийн хуудасны «үйл ажиллагаа»: хүрд, купон, бэлгийн карт,
 * сэтгэгдэл, хүсэл, хаяг, хадгалсан сагс, захиалгын мөрүүд.
 *
 * Эдгээр хүснэгтийн ихэнх нь owner-only RLS-тэй (wishlists, addresses,
 * saved_checkouts) эсвэл authenticated эрхгүй (gift_cards — код нууц), тиймээс
 * ажилтан мөн эсэхийг ЭНД шалгаад service role-оор уншина (#429-ийн сургамж:
 * нэг query-ийн permission алдаа бүх хэсгийг алга болгох ёсгүй — query бүр
 * тусдаа, алдаатай нь л хоосон буцна).
 */

export interface CustomerSpin {
  id: string;
  label: string;
  kind: SpinPrizeKind;
  tier: SpinTier;
  value: number;
  spin_type: SpinType;
  points_spent: number;
  created_at: string;
  fulfilled_at: string | null;
  expires_at: string | null;
  order: { id: string; order_no: string } | null;
}

export interface CustomerCoupon {
  id: string;
  code: string;
  type: "percent" | "fixed";
  value: number;
  max_discount: number | null;
  min_subtotal: number;
  source: string;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  used_up: boolean;
  created_at: string;
}

export interface CustomerRedemption {
  id: string;
  created_at: string;
  cancelled_at: string | null;
  coupon: { code: string; type: "percent" | "fixed"; value: number } | null;
  order: { id: string; order_no: string } | null;
}

export interface CustomerGiftCard {
  id: string;
  code: string;
  amount: number;
  status: GiftCardStatus;
  recipient_name: string;
  created_at: string;
  redeemed_at: string | null;
  points: number | null;
  expires_at: string | null;
  /** Энэ хэрэглэгч худалдаж авсан уу, ашигласан уу (хоёулаа байж болно). */
  bought: boolean;
  redeemed: boolean;
  order: { id: string; order_no: string } | null;
}

export interface CustomerReview {
  id: string;
  rating: number;
  body: string;
  status: ReviewStatus;
  reject_reason: ReviewRejectReason | null;
  created_at: string;
  target: { kind: "product" | "collection"; id: string; name: string } | null;
  /** Энэ бараа/багцын сэтгэгдлээр авсан оноо (review_rewards). */
  points: number | null;
}

export interface CustomerWish {
  kind: "product" | "collection" | "gift_card";
  id: string;
  name: string;
  brand: string | null;
  created_at: string;
}

export interface CustomerSavedCheckout {
  id: string;
  created_at: string;
  parts: string[];
}

export interface CustomerActivity {
  items: SummaryItem[];
  spins: CustomerSpin[];
  coupons: CustomerCoupon[];
  redemptions: CustomerRedemption[];
  giftCards: CustomerGiftCard[];
  reviews: CustomerReview[];
  wishes: CustomerWish[];
  addresses: AddressRow[];
  savedCheckouts: CustomerSavedCheckout[];
  /**
   * Уншиж чадаагүй хэсгүүд — хоосон («эргүүлээгүй») ба алдааг ялгана.
   * Админ «юу ч алга» гэж буруу дүгнэхээс сэргийлнэ.
   */
  failed: ActivitySection[];
  /** Дээд хязгаарт хүрсэн хэсгүүд — тоог «200+» гэж харуулна. */
  capped: ActivitySection[];
}

export type ActivitySection =
  | "items"
  | "spins"
  | "coupons"
  | "cards"
  | "reviews"
  | "wishes"
  | "addresses"
  | "saved";

/** Хэсэг бүрийн дээд мөр — тоо нь «N+» болох хил. */
export const ACTIVITY_LIMIT = {
  spins: 200,
  coupons: 100,
  cards: 100,
  reviews: 100,
} as const;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EMPTY: CustomerActivity = {
  failed: [],
  capped: [],
  items: [],
  spins: [],
  coupons: [],
  redemptions: [],
  giftCards: [],
  reviews: [],
  wishes: [],
  addresses: [],
  savedCheckouts: [],
};

type One<T> = T | T[] | null;
const one = <T>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

function log(label: string, error: { message: string } | null) {
  if (error) console.error(`customer activity: ${label}`, error.message);
}

/** Хадгалсан сагсны jsonb-ээс «Sauvage 5ml ×2» хэсгүүд. */
function savedParts(row: {
  items: unknown;
  collections: unknown;
  extras?: unknown;
  gift_card?: unknown;
}): string[] {
  const parts: string[] = [];
  const arr = (v: unknown) =>
    Array.isArray(v) ? (v as Record<string, unknown>[]) : [];
  for (const i of arr(row.items)) {
    const qty = Number(i.qty) > 1 ? ` ×${i.qty}` : "";
    parts.push(`${String(i.name ?? "")} ${i.ml ?? ""}ml${qty}`.trim());
  }
  for (const c of arr(row.collections))
    parts.push(`Багц: ${String(c.name ?? "")}${c.ml ? ` ${c.ml}ml` : ""}`);
  for (const e of arr(row.extras)) {
    const qty = Number(e.qty) > 1 ? ` ×${e.qty}` : "";
    parts.push(`${String(e.name ?? "")}${qty}`);
  }
  if (row.gift_card) parts.push("Бэлгийн карт");
  return parts;
}

export async function getCustomerActivity(
  userId: string,
): Promise<CustomerActivity> {
  // `.or()` шүүлтүүрт шууд орох тул UUID биш утгыг хэзээ ч дамжуулахгүй.
  if (!UUID_RE.test(userId)) return EMPTY;
  if (!(await getStaffUser())) return EMPTY;
  const db = createAdminClient();
  if (!db) return EMPTY;

  const [
    items,
    spins,
    coupons,
    redemptions,
    cards,
    reviews,
    rewards,
    collectionRewards,
    wishP,
    wishC,
    wishG,
    addresses,
    saved,
  ] = await Promise.all([
    // Захиалгын ID-г `.in()`-ээр URL-д жагсаавал олон захиалгатай хэрэглэгч
    // дээр URL хэтэрнэ — захиалгаар нь join хийж шүүнэ.
    db
      .from("order_items")
      .select(
        "order_id, line_kind, product_id, product_name, brand, ml, qty, collection_id, collection_name, is_gift, is_sample, line_no, orders!inner(user_id)",
      )
      .eq("orders.user_id", userId)
      .order("line_no", { ascending: true, nullsFirst: false }),
    db
      .from("spin_wheel_spins")
      .select(
        "id, label, kind, tier, value, spin_type, points_spent, created_at, fulfilled_at, expires_at, order:claim_order_id(id, order_no)",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(ACTIVITY_LIMIT.spins + 1),
    db
      .from("coupons")
      .select(
        "id, code, type, value, max_discount, min_subtotal, source, starts_at, ends_at, is_active, used_up, created_at",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(ACTIVITY_LIMIT.coupons + 1),
    db
      .from("coupon_redemptions")
      .select(
        "id, created_at, cancelled_at, coupon:coupons(code, type, value), order:orders(id, order_no)",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(ACTIVITY_LIMIT.coupons + 1),
    db
      .from("gift_cards")
      .select(
        "id, code, amount, status, recipient_name, created_at, redeemed_at, points, expires_at, buyer_id, redeemed_by, order:orders(id, order_no)",
      )
      .or(`buyer_id.eq.${userId},redeemed_by.eq.${userId}`)
      .order("created_at", { ascending: false })
      .limit(ACTIVITY_LIMIT.cards + 1),
    db
      .from("reviews")
      .select(
        "id, rating, body, status, reject_reason, created_at, product_id, collection_id, product:products(name), collection:collections(name)",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(ACTIVITY_LIMIT.reviews + 1),
    db
      .from("review_rewards")
      .select("product_id, points")
      .eq("user_id", userId),
    db
      .from("collection_review_rewards")
      .select("collection_id, points")
      .eq("user_id", userId),
    db
      .from("wishlists")
      .select("created_at, product:products(id, name, brand)")
      .eq("user_id", userId),
    db
      .from("collection_wishlists")
      .select("created_at, collection:collections(id, name)")
      .eq("user_id", userId),
    db
      .from("gift_card_wishlists")
      .select("created_at, design:gift_card_designs(id, title)")
      .eq("user_id", userId),
    db
      .from("addresses")
      .select("*")
      .eq("user_id", userId)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false }),
    db
      .from("saved_checkouts")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  for (const [label, r] of Object.entries({
    items,
    spins,
    coupons,
    redemptions,
    cards,
    reviews,
    rewards,
    collectionRewards,
    wishP,
    wishC,
    wishG,
    addresses,
    saved,
  }))
    log(label, r.error);

  const rewardBy = new Map<string, number>();
  for (const r of (rewards.data ?? []) as {
    product_id: string;
    points: number;
  }[])
    rewardBy.set(`p:${r.product_id}`, r.points);
  for (const r of (collectionRewards.data ?? []) as {
    collection_id: string;
    points: number;
  }[])
    rewardBy.set(`c:${r.collection_id}`, r.points);

  type RawReview = Omit<CustomerReview, "target" | "points"> & {
    product_id: string | null;
    collection_id: string | null;
    product: One<{ name: string }>;
    collection: One<{ name: string }>;
  };

  const wishes: CustomerWish[] = [
    ...(
      (wishP.data ?? []) as unknown as {
        created_at: string;
        product: One<{ id: string; name: string; brand: string }>;
      }[]
    ).flatMap((w) => {
      const p = one(w.product);
      return p
        ? [
            {
              kind: "product" as const,
              id: p.id,
              name: p.name,
              brand: p.brand,
              created_at: w.created_at,
            },
          ]
        : [];
    }),
    ...(
      (wishC.data ?? []) as unknown as {
        created_at: string;
        collection: One<{ id: string; name: string }>;
      }[]
    ).flatMap((w) => {
      const c = one(w.collection);
      return c
        ? [
            {
              kind: "collection" as const,
              id: c.id,
              name: c.name,
              brand: null,
              created_at: w.created_at,
            },
          ]
        : [];
    }),
    ...(
      (wishG.data ?? []) as unknown as {
        created_at: string;
        design: One<{ id: string; title: string }>;
      }[]
    ).flatMap((w) => {
      const d = one(w.design);
      return d
        ? [
            {
              kind: "gift_card" as const,
              id: d.id,
              name: d.title,
              brand: null,
              created_at: w.created_at,
            },
          ]
        : [];
    }),
  ].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));

  const failed: ActivitySection[] = [];
  const bad = (...rs: { error: unknown }[]) => rs.some((r) => r.error);
  if (bad(items)) failed.push("items");
  if (bad(spins)) failed.push("spins");
  if (bad(coupons, redemptions)) failed.push("coupons");
  if (bad(cards)) failed.push("cards");
  if (bad(reviews, rewards, collectionRewards)) failed.push("reviews");
  if (bad(wishP, wishC, wishG)) failed.push("wishes");
  if (bad(addresses)) failed.push("addresses");
  if (bad(saved)) failed.push("saved");

  // +1 мөр уншсан: хязгаараас ИЛҮҮ байвал л «N+», илүүг нь хаяна.
  const over = (r: { data: unknown[] | null }, limit: number) => {
    const n = r.data?.length ?? 0;
    if (n > limit && r.data) r.data.length = limit;
    return n > limit;
  };
  const capped: ActivitySection[] = [];
  if (over(spins, ACTIVITY_LIMIT.spins)) capped.push("spins");
  // `||` богино холболтоос болж хоёр дахь нь таслагдахгүй үлдэхээс сэргийлнэ.
  const couponsOver = over(coupons, ACTIVITY_LIMIT.coupons);
  const redemptionsOver = over(redemptions, ACTIVITY_LIMIT.coupons);
  if (couponsOver || redemptionsOver) capped.push("coupons");
  if (over(cards, ACTIVITY_LIMIT.cards)) capped.push("cards");
  if (over(reviews, ACTIVITY_LIMIT.reviews)) capped.push("reviews");

  return {
    failed,
    capped,
    // `orders!inner(user_id)` нь зөвхөн шүүлтүүр — мөрөнд үлдээхгүй.
    items: (
      (items.data ?? []) as unknown as (SummaryItem & {
        orders?: unknown;
      })[]
    ).map((i) => {
      const row = { ...i };
      delete row.orders;
      return row as SummaryItem;
    }),
    spins: (
      (spins.data ?? []) as unknown as (Omit<CustomerSpin, "order"> & {
        order: One<{ id: string; order_no: string }>;
      })[]
    ).map((s) => ({ ...s, order: one(s.order) })),
    coupons: (coupons.data ?? []) as CustomerCoupon[],
    redemptions: (
      (redemptions.data ?? []) as unknown as (Omit<
        CustomerRedemption,
        "coupon" | "order"
      > & {
        coupon: One<CustomerRedemption["coupon"]>;
        order: One<CustomerRedemption["order"]>;
      })[]
    ).map((r) => ({ ...r, coupon: one(r.coupon), order: one(r.order) })),
    giftCards: (
      (cards.data ?? []) as unknown as (Omit<
        CustomerGiftCard,
        "bought" | "redeemed" | "order"
      > & {
        buyer_id: string | null;
        redeemed_by: string | null;
        order: One<{ id: string; order_no: string }>;
      })[]
    ).map(({ buyer_id, redeemed_by, ...c }) => ({
      ...c,
      order: one(c.order),
      bought: buyer_id === userId,
      redeemed: redeemed_by === userId,
    })),
    reviews: ((reviews.data ?? []) as unknown as RawReview[]).map(
      ({ product_id, collection_id, product, collection, ...r }) => {
        const p = one(product);
        const c = one(collection);
        return {
          ...r,
          target:
            product_id && p
              ? { kind: "product" as const, id: product_id, name: p.name }
              : collection_id && c
                ? {
                    kind: "collection" as const,
                    id: collection_id,
                    name: c.name,
                  }
                : null,
          points:
            (product_id && rewardBy.get(`p:${product_id}`)) ||
            (collection_id && rewardBy.get(`c:${collection_id}`)) ||
            null,
        };
      },
    ),
    wishes,
    addresses: (addresses.data ?? []) as AddressRow[],
    savedCheckouts: (
      (saved.data ?? []) as {
        id: string;
        created_at: string;
        items: unknown;
        collections: unknown;
        extras?: unknown;
        gift_card?: unknown;
      }[]
    ).map((s) => ({
      id: s.id,
      created_at: s.created_at,
      parts: savedParts(s),
    })),
  };
}
