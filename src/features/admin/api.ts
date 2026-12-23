import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStaffUser } from "@/lib/auth/guard";
import { callRpc } from "@/lib/supabase/rpc";
import type {
  OrderRow,
  OrderItemRow,
  VialRow,
  OrderRefundAccountRow,
  OrderStatusHistoryRow,
  ProfileRow,
  CouponRow,
  HomeSectionRow,
  FaqRow,
  BlogPostRow,
  SpinPrizeKind,
  SpinTier,
  SpinType,
  SpinWheelPrizeRow,
  Sillage,
  Gender,
} from "@/db/types";
import {
  ORDER_STATUSES,
  DEFAULT_LOW_STOCK_ML,
  QPAY_FEE_PCT,
  FEATURE_FLAG_META,
  type FeatureFlag,
  type FeatureFlagMeta,
  type OrderStatus,
  type ProductStatus,
} from "@/lib/constants";
import { isFlagSettled } from "@/features/admin/lib/feature-flag-settled";
import * as Sentry from "@sentry/nextjs";
import { matchesSearch, searchTerms } from "@/lib/search";
import { stockState } from "./lib/stock-state";
import { PRODUCT_OPTION_LIMIT, type ProductOption } from "./lib/product-option";
import { customerSearchFilter } from "./lib/customer-search";
import { getTiersForUsers } from "@/features/tiers/server";
import type { UserTierKey } from "@/lib/constants";
import {
  COUPON_TABS,
  filterCoupons,
  type CouponFilterQuery,
  type CouponStatusFilter,
  type CouponTab,
  type PersonalOrigin,
} from "./lib/coupon-tabs";
import {
  CUSTOMER_OPTION_LIMIT,
  type CustomerOption,
} from "./lib/customer-option";
import { seriesBucket, ubIso, ubIsoEnd } from "./lib/date-range";
import {
  EMPTY_FINANCE,
  financeFromRow,
  type FinanceRow,
  type ReportExtraCategory,
  type ReportFinance,
  type ReportVial,
} from "./lib/report-finance";
import {
  getBottleLocks,
  isBottleLocked,
  NO_BOTTLE_LOCKS,
  type BottleLockState,
} from "@/features/products/bottle-stock";
import { collectionIdsOf } from "@/lib/orders/order-lines";
import { ubStartOfDay, ubStartOfMonth } from "@/lib/time";
import { getBaseCollections } from "@/features/collections/api";
import { grandPrizeState } from "@/features/lucky-wheel/prize-state";
import type { GrandPrizeState, MissTip } from "@/features/lucky-wheel/types";
import { CUSTOMER_LEDGER_LIMIT, GRAND_BUNDLE_ML } from "@/lib/constants";
import { effectivePrice } from "@/features/products/sale";

/**
 * Admin read access. Uses the cookie-bound client so staff RLS applies (admins
 * may read all orders / profiles via is_staff()). Returns empty data in demo.
 */

interface RevenueWindows {
  sales_today: number;
  sales_7d: number;
  sales_30d: number;
}

export interface DashboardData {
  /** УБ-ын өнөөдрийн 00:00-оос хойш. */
  salesToday: number;
  /** УБ-ын энэ сарын 1-ний 00:00-оос хойш. */
  salesMonth: number;
  /** Бүх цаг үеийн. */
  salesTotal: number;
  statusCounts: Record<OrderStatus, number>;
  recentOrders: OrderRow[];
  /** Product ids ranked by paid sales volume (best first). */
  topSellerIds: string[];
}

/**
 * Борлуулалт (client-defined) — the goods value of paid orders, with shipping,
 * coupon and loyalty deductions excluded (requirement_final.md «Борлуулалт
 * бодох арга») — is defined once, in SQL: `greatest(subtotal - discount -
 * coalesce(loyalty_used, 0), 0)` in migration 0046. It used to also exist as a
 * TypeScript function here; two definitions of the same money rule drift.
 */

export async function getDashboardData(): Promise<DashboardData | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  // Хил нь УБ-ын хуанлиар (сервер UTC-д ажилладаг тул host-ын цаг биш).
  const now = new Date();

  // Previously this was one `select("*").limit(500)` and everything below was
  // computed from that slice — so past 500 lifetime orders the revenue figures
  // and status counts went quietly and permanently wrong. Each number now has
  // its own bounded query: revenue is scoped by date (not by row count) and
  // the status tallies are SQL counts.
  const [{ data: revenue }, { data: recent }, ...statusResults] =
    await Promise.all([
      callRpc<RevenueWindows[]>(supabase, "admin_revenue_windows", {
        // RPC-ийн гурван хил нь чөлөөтэй: өнөөдөр / энэ сар / бүх цаг үе.
        p_today: ubStartOfDay(now).toISOString(),
        p_7d: ubStartOfMonth(now).toISOString(),
        p_30d: new Date(0).toISOString(),
      }),
      supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(8),
      ...ORDER_STATUSES.map((s) =>
        supabase
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("status", s),
      ),
    ]);

  const windows = revenue?.[0] ?? {
    sales_today: 0,
    sales_7d: 0,
    sales_30d: 0,
  };

  const statusCounts = Object.fromEntries(
    ORDER_STATUSES.map((s, i) => [s, statusResults[i]?.count ?? 0]),
  ) as Record<OrderStatus, number>;

  const hasPaidSales = windows.sales_30d > 0; // sales_30d = бүх цаг үе

  // Top sellers by actual paid volume — the same top_seller_products RPC the
  // storefront uses (audit R4: it excludes free gift lines and aggregates in
  // SQL, so the ranking never diverges or truncates). Falls back to the hot
  // tag in the dashboard when there are no sales yet.
  const topSellerIds: string[] = [];
  if (hasPaidSales) {
    const { data: ranked } = await supabase.rpc("top_seller_products", {
      p_limit: 20,
    });
    topSellerIds.push(
      ...(
        (ranked as { product_id: string; sold_qty: number }[] | null) ?? []
      ).map((r) => r.product_id),
    );
  }

  return {
    salesToday: windows.sales_today,
    salesMonth: windows.sales_7d,
    salesTotal: windows.sales_30d,
    statusCounts,
    recentOrders: (recent as OrderRow[] | null) ?? [],
    topSellerIds,
  };
}

export interface SidebarBadges {
  newOrders: number;
  outOfStock: number;
}

/** Counts shown on the admin sidebar: fresh orders + sold-out active goods. */
export async function getSidebarBadges(): Promise<SidebarBadges> {
  const supabase = await createClient();
  if (!supabase) return { newOrders: 0, outOfStock: 0 };
  // Both are SQL counts. This runs in `(admin)/layout.tsx` — on every admin
  // navigation — so it used to pull 10,000 inventory rows over the wire to
  // count them in JS. `available_ml` is a generated column (0046).
  const [{ count }, { count: outOfStock }] = await Promise.all([
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("order_type", "goods")
      .eq("status", "pending"),
    supabase
      .from("inventory")
      .select("product_id, products!inner(is_active)", {
        count: "exact",
        head: true,
      })
      .eq("products.is_active", true)
      .lte("available_ml", 0),
  ]);
  return { newOrders: count ?? 0, outOfStock: outOfStock ?? 0 };
}

/**
 * Ус нь ирсэн мөртлөө «Тун удахгүй» хэвээр байгаа бараа (0125) — самбарын
 * сануулга. Нөөц нэмэхэд «Дараа» дарсныг мартвал ус агуулахад байж байхад
 * худалдаанд гарахгүй өдөр өнгөрнө.
 */
export async function getLaunchReadyCount(): Promise<number> {
  const supabase = await createClient();
  if (!supabase) return 0;
  const { count, error } = await supabase
    .from("inventory")
    .select("product_id, products!inner(status)", {
      count: "exact",
      head: true,
    })
    .eq("products.status", "coming_soon")
    .gt("available_ml", 0);
  if (error) {
    Sentry.captureException(
      new Error(`getLaunchReadyCount failed: ${error.message}`),
    );
    return 0;
  }
  return count ?? 0;
}

export interface AdminNotification {
  id: string;
  kind: string;
  order_id: string | null;
  message: string;
  is_read: boolean;
  created_at: string;
}

/**
 * Уншаагүй мэдэгдлийн ТОО (самбарын карт).
 *
 * Самбар нь мөрүүдийг нь харуулахаа больсон — зөвхөн «хэдэн шинэ мэдэгдэл
 * байна» гэж хэлээд `/admin/notifications` руу илгээдэг — тул мөр татах
 * шаардлагагүй. Ингэснээр 20-иор тасалдсан «20+» гэсэн бүдэг тоо ч
 * жинхэнэ тоогоор солигдов.
 */
export async function getUnreadNotificationCount(): Promise<number> {
  const supabase = await createClient();
  if (!supabase) return 0;
  const { count } = await supabase
    .from("admin_notifications")
    .select("id", { count: "exact", head: true })
    .eq("is_read", false);
  return count ?? 0;
}

/**
 * Бүх мэдэгдэл (уншсан ба уншаагүй), шинэ нь эхэндээ — `/admin/notifications`
 * хуудасны түүх. Самбар дээрх карт зөвхөн уншаагүйг харуулдаг тул уншсаны
 * дараа мэдэгдэл хаашаа ч алга болдоггүй гэдгийг энэ хуудас баталгаажуулна.
 */
export async function getAllNotifications(
  limit = 100,
): Promise<AdminNotification[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("admin_notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data as unknown as AdminNotification[] | null) ?? [];
}

export interface QpayPaymentRecord {
  qpay_payment_id: string;
  amount: number;
  paid_at: string | null;
  wallet: string | null;
}

export async function getOrderDetail(id: string): Promise<{
  order: OrderRow;
  items: OrderItemRow[];
  history: OrderStatusHistoryRow[];
  customer: ProfileRow | null;
  /**
   * QPay-ийн гүйлгээнүүд (0089). Буцаалт нь гараар хийгддэг тул оператор
   * QPay-ийн порталаас хайх шаардлагатай — `payment_id` нь тэр хайлтын
   * түлхүүр бөгөөд маргаантай төлбөрийн цорын ганц нотолгоо.
   */
  payments: QpayPaymentRecord[];
  /** Хэрэглэгчийн бичсэн буцаалтын данс (0108) — буцаагдмагц устгагдана. */
  refundAccount: OrderRefundAccountRow | null;
  /** Мөрүүдэд түгжсэн хоосон сав (0146): vial_id → өнгө, хэмжээ. */
  vials: Map<string, Pick<VialRow, "style" | "ml">>;
  /** Хасагдсан бэлгийн барааны нэр: product_id → «Брэнд Нэр». */
  omittedGiftNames: Map<string, string>;
  /** Мөрүүдийн бэлэн (`base`) багцын id — нэг мөр болж харагдана. */
  baseCollectionIds: string[];
  /** Админы дотоод тэмдэглэл (0145) — хэрэглэгчид харагдахгүй. */
  adminNote: { note: string; updated_at: string } | null;
} | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("orders")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  const order = data as OrderRow | null;
  if (!order) return null;

  const [
    { data: items },
    { data: history },
    { data: payments },
    customer,
    { data: refundAccount },
  ] = await Promise.all([
    supabase.from("order_items").select("*").eq("order_id", id),
    supabase
      .from("order_status_history")
      .select("*")
      .eq("order_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("qpay_payments")
      .select("qpay_payment_id, amount, paid_at, wallet")
      .eq("order_id", id)
      .order("paid_at", { ascending: true }),
    order.user_id
      ? supabase
          .from("profiles")
          .select("*")
          .eq("id", order.user_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("order_refund_accounts")
      .select("*")
      .eq("order_id", id)
      .maybeSingle(),
  ]);

  const rows = (items as OrderItemRow[] | null) ?? [];
  const vialIds = [
    ...new Set(rows.map((i) => i.vial_id).filter((v): v is string => !!v)),
  ];
  const giftIds = (order.omitted_gifts ?? []).map((g) => g.product_id);
  const collectionIds = collectionIdsOf(rows);
  const [
    { data: vialRows },
    { data: giftRows },
    { data: baseRows },
    { data: noteRow },
  ] = await Promise.all([
    vialIds.length
      ? supabase.from("vials").select("id, style, ml").in("id", vialIds)
      : Promise.resolve({ data: [] }),
    giftIds.length
      ? supabase.from("products").select("id, brand, name").in("id", giftIds)
      : Promise.resolve({ data: [] }),
    collectionIds.length
      ? supabase
          .from("collections")
          .select("id")
          .in("id", collectionIds)
          .eq("type", "base")
      : Promise.resolve({ data: [] }),
    // 0145 хэрэгжээгүй бол алдаа → null (тэмдэглэлгүй мэт).
    supabase
      .from("order_admin_notes")
      .select("note, updated_at")
      .eq("order_id", id)
      .maybeSingle(),
  ]);

  return {
    order,
    items: rows,
    baseCollectionIds: ((baseRows as { id: string }[] | null) ?? []).map(
      (r) => r.id,
    ),
    adminNote: (noteRow as { note: string; updated_at: string } | null) ?? null,
    history: (history as OrderStatusHistoryRow[] | null) ?? [],
    customer: (customer.data as ProfileRow | null) ?? null,
    payments: (payments as QpayPaymentRecord[] | null) ?? [],
    refundAccount: (refundAccount as OrderRefundAccountRow | null) ?? null,
    vials: new Map(
      ((vialRows as Pick<VialRow, "id" | "style" | "ml">[] | null) ?? []).map(
        (v) => [v.id, { style: v.style, ml: v.ml }],
      ),
    ),
    omittedGiftNames: new Map(
      (
        (giftRows as { id: string; brand: string; name: string }[] | null) ?? []
      ).map((p) => [p.id, `${p.brand} ${p.name}`]),
    ),
  };
}

/** `.in("id", …)` нэг удаад хэдэн id илгээх вэ — URL урт хэтрэхээс сэргийлнэ. */
const CUSTOMER_ID_CHUNK = 100;

/**
 * Хэрэглэгчийн сонгогчийн мөрүүд (купоны эзэн сонгох).
 *
 * Хоёр горимтой:
 *   · `q` — нэр эсвэл утсаар (хэрэглэгчийн жагсаалттай ижил шүүлтүүр) эхний
 *     `limit` мөр. Өмнө нь бүх `profiles`-ыг нэг дор татдаг байсан нь Supabase-ийн
 *     1000 мөрийн хязгаарт хүрэхэд үлдсэнийг нь чимээгүй нууна.
 *   · `ids` — купоны хүснэгтийн эзэмшигчдийн нэр. Хэчнээн купон байхаас үл
 *     хамааран бүгдийг буцаана (хэсэгчлэн асууна), хязгаар үйлчлэхгүй.
 */
export async function getCustomerOptions({
  q,
  ids,
  limit = CUSTOMER_OPTION_LIMIT,
}: {
  q?: string;
  ids?: string[];
  limit?: number;
} = {}): Promise<CustomerOption[]> {
  if (ids && ids.length === 0) return [];
  const supabase = await createClient();
  if (!supabase) return [];

  type Row = { id: string; full_name: string | null; phone: string | null };
  const toOption = (r: Row): CustomerOption => ({
    id: r.id,
    full_name: r.full_name ?? "",
    phone: r.phone,
  });

  if (ids) {
    const unique = [...new Set(ids)];
    const chunks: string[][] = [];
    for (let i = 0; i < unique.length; i += CUSTOMER_ID_CHUNK) {
      chunks.push(unique.slice(i, i + CUSTOMER_ID_CHUNK));
    }
    const results = await Promise.all(
      chunks.map((chunk) =>
        supabase
          .from("profiles")
          .select("id, full_name, phone")
          .in("id", chunk),
      ),
    );
    return results.flatMap((r) =>
      ((r.data as Row[] | null) ?? []).map(toOption),
    );
  }

  let query = supabase
    .from("profiles")
    .select("id, full_name, phone")
    .order("full_name", { ascending: true })
    .limit(limit);
  const filter = q ? customerSearchFilter(q) : null;
  if (filter) query = query.or(filter);
  const { data } = await query;
  return ((data as Row[] | null) ?? []).map(toOption);
}

/** Rows per page for the customers list — server-side, like orders. */
export const CUSTOMERS_PER_PAGE = 50;

export async function getCustomers(
  search?: string,
  page = 0,
): Promise<{
  rows: (ProfileRow & { tier: UserTierKey | null })[];
  total: number | null;
}> {
  const supabase = await createClient();
  if (!supabase) return { rows: [], total: null };
  let query = supabase
    .from("profiles")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false });
  const filter = search ? customerSearchFilter(search) : null;
  if (filter) query = query.or(filter);
  // The old `.limit(200)` hid every customer past the 200th, search included.
  const { data, count } = await query.range(
    page * CUSTOMERS_PER_PAGE,
    page * CUSTOMERS_PER_PAGE + CUSTOMERS_PER_PAGE - 1,
  );
  const rows = (data as ProfileRow[] | null) ?? [];
  // Түвшин (feature flag `user_tiers`) — хаалттай бол бүгд null.
  const tiers = await getTiersForUsers(rows.map((r) => r.id));
  return {
    rows: rows.map((r) => ({ ...r, tier: tiers[r.id] ?? null })),
    total: count ?? 0,
  };
}

/** One ml size as the admin edits it (product_variants). */
export interface AdminVariant {
  ml: number;
  /** Үндсэн үнэ — админы гараар бичсэн, юу ч үүнийг гаргаж бодохгүй. */
  price: number;
  /** Хямдарсан үнэ, эсвэл null (0054) — байвал бодитоор төлөх дүн. */
  salePrice: number | null;
  /** Хямдралын хугацаа (0166, ISO) — null бол тэр талдаа хязгааргүй. */
  saleStartsAt: string | null;
  saleEndsAt: string | null;
  isActive: boolean;
  /**
   * Савны түгжээнээс чөлөөлсөн эсэх (0095) — өөр өнгийн саванд цутгахыг
   * админ зөвшөөрсөн ганц хэмжээ. `isActive`-ийг ОРЛОХГҮЙ.
   */
  bottleOverride: boolean;
}

/** A gallery row as the admin edits it (product_images). */
export interface AdminProductImage {
  id: string;
  url: string;
  alt: string | null;
  sort_order: number;
  /** Ticked = the storefront shows it (0049). */
  is_visible: boolean;
  /** Тунгалаг cutout (0206). */
  cutout_url?: string | null;
}

export interface AdminProduct {
  id: string;
  slug: string;
  name: string;
  brand: string;
  gender: string;
  concentration: string;
  /** Үнэрийн хүч (0078) — quiz-ийн эрчмийн тэнхлэг. */
  sillage: Sillage;
  /** Үнэр барилт (0083) — админы бичсэн текст, ж: «4-6 цаг». */
  longevity: string;
  /** Үнэрийн тархалт (0224) — чөлөөт текст, ж: «1–2 м». */
  projection: string;
  scentFamilies: string[];
  seasons: string[];
  description: string;
  notesDescription: string;
  usageDescription: string;
  images: AdminProductImage[];
  variants: AdminVariant[];
  notesTop: string[];
  notesHeart: string[];
  notesBase: string[];
  originCountry: string | null;
  releaseYear: number | null;
  bottlePrice: number;
  bottleMl: number;
  /** `status === "active"` — хуучин уншигчдад (0125 trigger тэнцүүлнэ). */
  isActive: boolean;
  /** Барааны амьдралын мөчлөг (0125). */
  status: ProductStatus;
  /**
   * Анх худалдаанд гарсан мөч. Байвал бараа дахин «Тун удахгүй» болж
   * чадахгүй (`canBeComingSoon`).
   */
  launchedAt: string | null;
  /** «Тун удахгүй» үеийн ойролцоо хугацаа, ж: «10-р сарын сүүлээр». */
  comingSoonNote: string | null;
  /** «Онцлох» тэмдэг (0055). */
  isFeatured: boolean;
  startingPrice: number;
  /**
   * Энэ барааны ӨНГӨНД (хүйс) хаагдсан хэмжээнүүд (0095). Бараанаас
   * хамаарахгүй, дэлгүүрийн хэмжээнд хаагдсан — мөрөн дээр анхааруулга
   * харуулж, «чөлөөлөх» үйлдлийг санал болгоход хэрэглэнэ.
   */
  bottleLockedMls: number[];
  /** on_hand_ml − reserved_ml: what the shop can actually still sell. */
  availableMl: number;
  /** Physical ml in the source bottle, reservations included. */
  onHandMl: number;
  /** ml promised to orders that are placed but not yet committed. */
  reservedMl: number;
  lowStockMl: number;
  tags: string[];
  /** Free-form internal tag slugs (0035_custom_tags). */
  customTags: string[];
  /** First image the storefront actually shows, if any. */
  imageUrl: string | null;
  /** Gallery pictures the admin has not ticked for the storefront yet. */
  hiddenImageCount: number;
  /** Bottle photo the AI works from (0031a_product_reference_image). */
  referenceImageUrl: string | null;
  /** Latest AI generation state (ai-image-generation §8). */
  imageStatus: "none" | "pending" | "generating" | "done" | "failed";
  imageResultUrl: string | null;
  imageGenId: string | null;
  imagePrompt: string;
  imageError: string | null;
}

const ADMIN_PRODUCT_SELECT = `
  id, slug, name, brand, gender, concentration, sillage, longevity,
  projection, scent_families, seasons,
  description, notes_description, usage_description,
  notes_top, notes_heart, notes_base, origin_country, release_year,
  bottle_ml, is_active, status, launched_at, coming_soon_note,
  is_featured,
  product_images ( id, url, alt, sort_order, is_visible, cutout_url ),
  product_variants ( id, ml, price, sale_price, sale_starts_at, sale_ends_at, is_active, variant_price ),
  inventory ( on_hand_ml, reserved_ml, low_stock_ml ),
  product_tags ( tags ( slug ) ),
  product_image_generations ( id, status, result_url, prompt, error, created_at )
`;

interface GenRow {
  id: string;
  status: "pending" | "generating" | "done" | "failed";
  result_url: string | null;
  prompt: string;
  error: string | null;
  created_at: string;
}

interface AdminProductRow {
  id: string;
  slug: string;
  name: string;
  brand: string;
  gender: string;
  concentration: string;
  sillage: Sillage | null;
  longevity: string | null;
  projection?: string | null;
  scent_families: string[] | null;
  seasons: string[] | null;
  description: string;
  notes_description: string | null;
  usage_description: string | null;
  notes_top: string[];
  notes_heart: string[];
  notes_base: string[];
  origin_country: string | null;
  release_year: number | null;
  /** `select`-д ороогүй — `attachPrivate()` нөхнө (0131). */
  bottle_price?: number;
  bottle_ml: number;
  is_active: boolean;
  status: ProductStatus;
  launched_at: string | null;
  coming_soon_note: string | null;
  is_featured?: boolean | null;
  /** `select`-д ороогүй — `attachPrivate()` нөхнө (0131). */
  reference_image_url?: string | null;
  product_images: AdminProductImage[];
  product_variants: {
    id: string;
    ml: number;
    price: number;
    sale_price: number | null;
    sale_starts_at: string | null;
    sale_ends_at: string | null;
    is_active: boolean;
    /** SQL-ийн бодит үнэ (0181) — гар хямдрал + арга хэмжээ. */
    variant_price?: number | null;
  }[];
  inventory:
    | { on_hand_ml: number; reserved_ml: number; low_stock_ml: number }
    | { on_hand_ml: number; reserved_ml: number; low_stock_ml: number }[]
    | null;
  product_tags: { tags: { slug: string } | { slug: string }[] | null }[];
  product_image_generations?: GenRow[];
}

function mapAdminProduct(
  r: AdminProductRow,
  /** Дэлгүүрийн хэмжээнд хаагдсан «хүйс:ml» хослолууд (0095). */
  locks: BottleLockState = NO_BOTTLE_LOCKS,
): AdminProduct {
  const inv = Array.isArray(r.inventory) ? r.inventory[0] : r.inventory;
  // Жагсаалтын «-аас» үнэ нь бодитоор төлөх дүнгээр (хямдрал орсон, 0054;
  // арга хэмжээ 0181 — SQL-ийн `variant_price`, байхгүй бол гар хямдралын толь).
  const prices = r.product_variants
    .filter((v) => v.is_active)
    .map((v) =>
      typeof v.variant_price === "number"
        ? Math.min(v.variant_price, v.price)
        : effectivePrice(v),
    );
  const tags = r.product_tags
    .map((pt) => (Array.isArray(pt.tags) ? pt.tags[0] : pt.tags)?.slug)
    .filter((s): s is string => Boolean(s));
  const images = [...(r.product_images ?? [])].sort(
    (a, b) => a.sort_order - b.sort_order,
  );
  const gen = [...(r.product_image_generations ?? [])].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  )[0];
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    brand: r.brand,
    gender: r.gender,
    concentration: r.concentration,
    // 0078-ийн өмнөх сан дээр багана байхгүй байж болно — тэр үед «дундаж».
    sillage: r.sillage ?? "medium",
    longevity: r.longevity ?? "",
    projection: r.projection ?? "",
    scentFamilies: r.scent_families ?? [],
    seasons: r.seasons ?? [],
    description: r.description,
    notesDescription: r.notes_description ?? "",
    usageDescription: r.usage_description ?? "",
    images,
    variants: [...r.product_variants]
      .sort((a, b) => a.ml - b.ml)
      .map((v) => ({
        ml: v.ml,
        price: v.price,
        salePrice: v.sale_price,
        saleStartsAt: v.sale_starts_at,
        saleEndsAt: v.sale_ends_at,
        isActive: v.is_active,
        // Чөлөөлөлтийг багана уншиж биш, кэштэй жагсаалтаас (0095) — 0095
        // ажиллаагүй сан дээр админы жагсаалт унах ёсгүй.
        bottleOverride: locks.exempt.has(v.id),
      })),
    notesTop: r.notes_top,
    notesHeart: r.notes_heart,
    notesBase: r.notes_base,
    originCountry: r.origin_country,
    releaseYear: r.release_year,
    bottlePrice: r.bottle_price ?? 0,
    bottleMl: r.bottle_ml,
    isActive: r.is_active,
    status: r.status,
    launchedAt: r.launched_at,
    comingSoonNote: r.coming_soon_note,
    isFeatured: r.is_featured === true,
    startingPrice: prices.length ? Math.min(...prices) : 0,
    // Чөлөөлсөн хэмжээ ч ЭНД ОРНО: мөрөн дээр «чөлөөлсөн» гэж харуулж,
    // цуцлах үйлдлийг санал болгох ёстой (variantId дамжуулахгүй). Савны
    // тоон горимд (0152) хувилбар бүр өөрийн савтай — id-аар шийднэ.
    bottleLockedMls: r.product_variants
      .filter((v) =>
        isBottleLocked(
          locks,
          r.gender as Gender,
          v.ml,
          locks.vialMode ? v.id : undefined,
        ),
      )
      .map((v) => v.ml)
      .sort((a, b) => a - b),
    availableMl: inv ? inv.on_hand_ml - inv.reserved_ml : 0,
    // Kept alongside `availableMl` because the products list now owns stock
    // management outright: an operator correcting ml downward has to see how
    // much is already reserved, or the floor rejection reads as arbitrary.
    onHandMl: inv?.on_hand_ml ?? 0,
    reservedMl: inv?.reserved_ml ?? 0,
    lowStockMl: inv?.low_stock_ml ?? DEFAULT_LOW_STOCK_ML,
    tags,
    // Filled by the callers' separate custom-tags query (audit R2 — an
    // embedded select would fail wholesale on a DB without 0035).
    customTags: [],
    imageUrl: images.find((i) => i.is_visible !== false)?.url ?? null,
    hiddenImageCount: images.filter((i) => i.is_visible === false).length,
    referenceImageUrl: r.reference_image_url ?? null,
    imageStatus: gen?.status ?? "none",
    imageResultUrl: gen?.result_url ?? null,
    imageGenId: gen?.id ?? null,
    imagePrompt: gen?.prompt ?? "",
    imageError: gen?.error ?? null,
  };
}

/**
 * Hard cap on the whole-catalogue fetch. This query had no `.limit()` at all,
 * which does not mean "everything" — it means PostgREST's `db-max-rows`
 * silently truncates. An explicit cap plus `productsWereCapped` makes the
 * ceiling visible instead: the shop is told rather than quietly shown fewer
 * goods.
 *
 * Барааны ЖАГСААЛТ энэ замаар явахаа больсон (`getAdminProductPage`); энд
 * үлдсэн дуудагчид (хяналтын самбар, тайлан, бэлгийн сан, нүүрийн хэсэг) нь
 * бүх каталогийг үнэхээр шаарддаг.
 */
export const ADMIN_PRODUCTS_CAP = 2000;

type ServerClient = NonNullable<Awaited<ReturnType<typeof createClient>>>;

/**
 * `bottle_price` ба `reference_image_url`-ийг мөрүүдэд нөхнө. 0131-аас хойш
 * эдгээр нь anon/authenticated-д SELECT эрхгүй тул staff-only
 * `admin_product_private()`-ээр уншина.
 *
 * Буцаах утга нь амжилттай эсэх. Засах хуудас (`getAdminProduct`) бүтэлгүйтвэл
 * шидэх ёстой — эс тэгвэл форм `bottlePrice: 0`-ийг хадгалж жинхэнэ өртгийг
 * дарна.
 */
async function attachPrivate(
  supabase: ServerClient,
  rows: AdminProductRow[],
): Promise<boolean> {
  if (!rows.length) return true;
  const { data, error } = await callRpc<
    { id: string; bottle_price: number; reference_image_url: string | null }[]
  >(supabase, "admin_product_private", { p_ids: rows.map((r) => r.id) });
  let found = data;
  if (error || !found) {
    // 0131 хараахан хэрэгжээгүй сан (код migration-оос түрүүлж deploy
    // хийгдсэн): тэнд баганууд шууд уншигдана. 0131-ын дараа энэ нь
    // permission denied өгч `false` болно.
    const direct = await supabase
      .from("products")
      .select("id, bottle_price, reference_image_url")
      .in(
        "id",
        rows.map((r) => r.id),
      );
    found = direct.data as typeof data;
    if (direct.error || !found) {
      Sentry.captureException(
        new Error(
          `admin_product_private failed: ${error?.message ?? "no rows"}`,
        ),
      );
      return false;
    }
  }
  const byId = new Map(found.map((d) => [d.id, d]));
  for (const r of rows) {
    const p = byId.get(r.id);
    if (!p) return false;
    r.bottle_price = p.bottle_price;
    r.reference_image_url = p.reference_image_url;
  }
  return true;
}

export async function getAdminProducts(): Promise<AdminProduct[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("products")
    .select(ADMIN_PRODUCT_SELECT)
    .order("created_at", { ascending: false })
    .limit(ADMIN_PRODUCTS_CAP);
  const list = (data as unknown as AdminProductRow[] | null) ?? [];
  // Эдгээр дуудагч өртөг харуулдаггүй — бүтэлгүйтвэл 0 үлдэнэ (Sentry-д бий).
  await attachPrivate(supabase, list);
  const locks = await getBottleLocks();
  return list.map((r) => mapAdminProduct(r, locks));
}

/**
 * Барааны сонгогчийн жагсаалт (бэлгийн сан, нүүрийн хэсэг, багцын форм).
 *
 * `ids` өгвөл ЯГ тэдгээрийг буцаана (сонгогдсон бараа хайлтаас үл хамааран
 * нэрээрээ харагдах ёстой); үгүй бол хайлтад таарсан эхний `limit` мөр.
 *
 * Өмнө нь эдгээр гурван дэлгэц бүх каталогийг сервер дээр татаж аваад браузар
 * руу бүтнээр нь дамжуулж, хайлтыг санах ойд хийдэг байв (0063).
 */
export async function getProductOptions({
  q,
  ids,
  limit = PRODUCT_OPTION_LIMIT,
}: {
  q?: string;
  ids?: string[];
  limit?: number;
} = {}): Promise<ProductOption[]> {
  if (ids && ids.length === 0) return [];
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await callRpc<
    {
      id: string;
      name: string;
      brand: string;
      is_active: boolean;
      available_ml: number;
      price_by_ml: Record<string, number> | null;
      base_price_by_ml?: Record<string, number> | null;
    }[]
  >(supabase, "admin_product_options", {
    p_terms: !ids && q?.trim() ? searchTerms(q) : null,
    p_ids: ids ?? null,
    // id-гаар асуухад бүгдийг нь буцаах ёстой — хайлтын хязгаар үйлчлэхгүй.
    p_limit: ids ? ids.length : limit,
  });
  if (error || !data) {
    Sentry.captureException(
      new Error(`admin_product_options failed: ${error?.message ?? "no rows"}`),
    );
    return [];
  }
  return data.map((r) => ({
    id: r.id,
    name: r.name,
    brand: r.brand,
    isActive: r.is_active,
    availableMl: r.available_ml,
    priceByMl: Object.fromEntries(
      Object.entries(r.price_by_ml ?? {}).map(([ml, price]) => [
        Number(ml),
        Number(price),
      ]),
    ),
    basePriceByMl: Object.fromEntries(
      Object.entries(r.base_price_by_ml ?? r.price_by_ml ?? {}).map(
        ([ml, price]) => [Number(ml), Number(price)],
      ),
    ),
  }));
}

/**
 * Каталогийн НИЙТ барааны тоо — сонгогчийн толгойд «нийт 75 ус» гэж хэлэхэд.
 *
 * Сонгогч нь ихдээ `PRODUCT_OPTION_MAX` мөр уншдаг тул «бүгд энд байна уу?»
 * гэдэг нь жагсаалтаас өөрөө уншигдахгүй — тоог нь тусад нь хэлж байж админ
 * ус дутуу эсэхийг хардаж чадна. `head: true` тул мөр татахгүй, зөвхөн тоо.
 */
export async function countProducts(): Promise<number> {
  const supabase = await createClient();
  if (!supabase) return 0;
  const { count, error } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true });
  if (error) {
    Sentry.captureException(
      new Error(`countProducts failed: ${error.message}`),
    );
    return 0;
  }
  return count ?? 0;
}

/** Нэг барааны үлдэгдлийн мөр (`admin_stock_overview`). */
export interface StockRow {
  id: string;
  name: string;
  brand: string;
  isActive: boolean;
  availableMl: number;
  lowStockMl: number;
  state: "ok" | "low" | "soldout";
}

export interface StockOverview {
  /** Доорх дөрөв нь БҮХ каталогийн тухай — шүүлтээс хамаарахгүй. */
  totalProducts: number;
  lowCount: number;
  soldoutCount: number;
  totalAvailableMl: number;
  /** Шүүлтэд таарсан мөрийн бүтэн тоо. `items.length` нь үүнээс бага байж болно. */
  matchedCount: number;
  /** Үлдэгдэл багаас нь эрэмбэлсэн, ихдээ `limit` мөр. */
  items: StockRow[];
}

const EMPTY_OVERVIEW: StockOverview = {
  totalProducts: 0,
  lowCount: 0,
  soldoutCount: 0,
  totalAvailableMl: 0,
  matchedCount: 0,
  items: [],
};

/** `getStockOverview()`-ийн жагсаалтын шүүлт (0065). */
export interface StockOverviewQuery {
  /** Хэдэн мөр унших. Тоолуурт нөлөөлөхгүй. */
  limit?: number;
  /** Зөвхөн энэ төлөв; `"attention"` = `ok` биш бүгд. */
  state?: StockRow["state"] | "attention";
  /** Нуусан барааг жагсаалтаас гаргах. */
  activeOnly?: boolean;
}

/**
 * Үлдэгдлийн нэгдсэн тойм — самбар, тайлан, хэвлэх хуудас гурвын НЭГ эх сурвалж.
 *
 * Гурвуулаа өмнө нь `getAdminProducts()`-оор бүх каталогийг татаж аваад JS
 * дотор тоолж, эрэмбэлдэг байв (0062). Одоо нэг дуудлага, зөвхөн `limit` мөр.
 *
 * Шүүлт нь SQL-д (0065) байх нь ЗАЙЛШГҮЙ: жагсаалт `available_ml`-ээр
 * эрэмбэлэгддэг тул дууссан бараа «бага» бараа бүгдээс өмнө орно. Хязгаарлаж
 * аваад JS дотор `state`-ээр шүүвэл хязгаар нь буруу мөрөөр дүүрч, дуудагч
 * хоосон жагсаалт хардаг.
 */
export async function getStockOverview({
  limit = 50,
  state,
  activeOnly = false,
}: StockOverviewQuery = {}): Promise<StockOverview> {
  const supabase = await createClient();
  if (!supabase) return EMPTY_OVERVIEW;

  const { data, error } = await callRpc<
    {
      total_products: number;
      low_count: number;
      soldout_count: number;
      total_available_ml: number;
      matched_count: number;
      items: {
        id: string;
        name: string;
        brand: string;
        is_active: boolean;
        available_ml: number;
        low_stock_ml: number;
        state: StockRow["state"];
      }[];
    }[]
  >(supabase, "admin_stock_overview", {
    p_limit: limit,
    p_state: state ?? null,
    p_active_only: activeOnly,
  });

  const row = data?.[0];
  if (error || !row) {
    Sentry.captureException(
      new Error(`admin_stock_overview failed: ${error?.message ?? "no rows"}`),
    );
    return EMPTY_OVERVIEW;
  }
  return {
    totalProducts: Number(row.total_products),
    lowCount: Number(row.low_count),
    soldoutCount: Number(row.soldout_count),
    totalAvailableMl: Number(row.total_available_ml),
    matchedCount: Number(row.matched_count),
    items: (row.items ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      brand: r.brand,
      isActive: r.is_active,
      availableMl: r.available_ml,
      lowStockMl: r.low_stock_ml,
      state: r.state,
    })),
  };
}

/** Rows per page for the products list — server-side, like orders/customers. */
export const ADMIN_PRODUCTS_PER_PAGE = 50;

/** Барааны жагсаалтын URL-д байгаа төлөв бүхэлдээ. */
export interface AdminProductQuery {
  /** Нэр / брэнд / нэмэлт таг (дэлгүүрийнхтэй ижил хэвийн болголт). */
  q?: string;
  /** '' | 'active' | 'coming_soon' | 'hidden' (0125) */
  visibility?: string;
  /** '' | 'ok' | 'low' | 'soldout' */
  stock?: string;
  /** Зөвхөн «Онцлох» тэмдэгтэй бараа (0055). Харагдацаас хамааралгүй. */
  featured?: boolean;
  /** '' | 'brand' | 'price-asc' | 'price-desc' | 'stock' */
  sort?: string;
  /** Zero-based. */
  page?: number;
}

/**
 * Админы барааны жагсаалтын НЭГ ХУУДАС.
 *
 * Шүүлт, эрэмбэ, хуудаслалт нь `admin_product_page()` дотор (0060). Өмнө нь
 * энэ дэлгэц 2000 барааг бүтнээр нь татаж аваад JS дотор шүүдэг байсан бөгөөд
 * хуудаслалт огт байгаагүй — 2000-аас цааших бараа хайлтад ч олдохгүй байв
 * (backlog H2).
 *
 * `total` нь `null` бол demo горим (Supabase тохируулаагүй).
 */
export async function getAdminProductPage(
  query: AdminProductQuery = {},
): Promise<{ rows: AdminProduct[]; total: number | null }> {
  const supabase = await createClient();
  if (!supabase) return { rows: [], total: null };

  const page = Math.max(0, query.page ?? 0);
  const { data, error } = await callRpc<{ total: number; id: string }[]>(
    supabase,
    "admin_product_page",
    {
      // Админ нэг үсэг бичихэд ч шүүгдэх ёстой тул дэлгүүрийн
      // `MIN_SEARCH_LENGTH` босго энд үйлчлэхгүй.
      p_terms: query.q?.trim() ? searchTerms(query.q) : null,
      p_visibility: query.visibility || null,
      p_stock: query.stock || null,
      p_featured: query.featured ? true : null,
      p_sort: query.sort || null,
      p_page: page + 1,
      p_per_page: ADMIN_PRODUCTS_PER_PAGE,
    },
  );

  if (error || !data) {
    // 0060 хараахан хэрэгжээгүй сан дээр ч жагсаалт ажиллах ёстой.
    Sentry.captureException(
      new Error(`admin_product_page failed: ${error?.message ?? "no rows"}`),
    );
    return memoryProductPage(query, page);
  }

  const ids = data.map((r) => r.id);
  if (!ids.length) return { rows: [], total: 0 };

  const { data: rows } = await supabase
    .from("products")
    .select(ADMIN_PRODUCT_SELECT)
    .in("id", ids);
  const list = (rows as unknown as AdminProductRow[] | null) ?? [];
  // Жагсаалт өртөг харуулдаггүй — бүтэлгүйтвэл 0 үлдэнэ (Sentry-д бий).
  await attachPrivate(supabase, list);
  const locks = await getBottleLocks();
  const byId = new Map(list.map((r) => [r.id, mapAdminProduct(r, locks)]));
  return {
    // Эрэмбийг SQL шийдсэн — `in()` нь дарааллыг хадгалдаггүй тул сэргээнэ.
    rows: ids
      .map((id) => byId.get(id))
      .filter((p): p is AdminProduct => Boolean(p)),
    total: data[0] ? Number(data[0].total) : 0,
  };
}

/**
 * Санах ойн зам — RPC унасан үеийн нөөц. Дүрмүүд нь `admin_product_page()`-тэй
 * нэг мөр байх ёстой.
 */
async function memoryProductPage(
  query: AdminProductQuery,
  page: number,
): Promise<{ rows: AdminProduct[]; total: number | null }> {
  let items = await getAdminProducts();

  if (query.q?.trim()) {
    const haystack = (p: AdminProduct) => `${p.name} ${p.brand}`;
    items = items.filter((p) => matchesSearch(haystack(p), query.q!));
  }
  // `admin_product_page()`-тэй ижил: шүүлтүүр бүр яг нэг төлөв (0125).
  if (query.visibility && query.visibility !== "")
    items = items.filter((p) => p.status === query.visibility);
  if (query.stock)
    items = items.filter(
      (p) => stockState(p.availableMl, p.lowStockMl) === query.stock,
    );
  if (query.featured) items = items.filter((p) => p.isFeatured);

  items = [...items].sort((a, b) => {
    switch (query.sort) {
      case "brand":
        return a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name);
      case "price-asc":
        return (
          a.startingPrice - b.startingPrice || a.name.localeCompare(b.name)
        );
      case "price-desc":
        return (
          b.startingPrice - a.startingPrice || a.name.localeCompare(b.name)
        );
      case "stock":
        return a.availableMl - b.availableMl || a.name.localeCompare(b.name);
      default:
        return a.name.localeCompare(b.name);
    }
  });

  const start = page * ADMIN_PRODUCTS_PER_PAGE;
  return {
    rows: items.slice(start, start + ADMIN_PRODUCTS_PER_PAGE),
    total: items.length,
  };
}

export async function getAdminProduct(
  id: string,
): Promise<AdminProduct | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("products")
    .select(ADMIN_PRODUCT_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const row = data as unknown as AdminProductRow;
  if (!(await attachPrivate(supabase, [row])))
    throw new Error("Барааны өртгийн мэдээллийг уншиж чадсангүй.");
  const product = mapAdminProduct(row, await getBottleLocks());

  // Separate tolerant query (audit R2): a DB without 0035 still edits fine,
  // just without the custom-tag picker preselection.
  const { data: ctRows } = await supabase
    .from("product_custom_tags")
    .select("custom_tags ( slug )")
    .eq("product_id", id);
  if (ctRows) {
    product.customTags = (
      ctRows as unknown as {
        custom_tags: { slug: string } | { slug: string }[] | null;
      }[]
    )
      .map(
        (r) =>
          (Array.isArray(r.custom_tags) ? r.custom_tags[0] : r.custom_tags)
            ?.slug,
      )
      .filter((s): s is string => Boolean(s));
  }
  return product;
}

export interface CustomerLedgerRow {
  id: string;
  delta: number;
  reason: string;
  created_at: string;
  /** false = захиалгын оноо түгжээтэй (үлдэгдэлд ороогүй). */
  released: boolean;
  order: { id: string; order_no: string; order_type: string } | null;
  gift_card: { code: string } | null;
  /** `admin_adjust` мөрийг зассан ажилтан (0240). */
  actor: { full_name: string | null } | null;
  /** `admin_adjust` мөрийн шалтгаан (0242). 0242-оос өмнө null. */
  note?: string | null;
}

export async function getCustomerDetail(
  id: string,
  /** V point түүхийн дээд мөр — «Цааш үзэх» илүүг хүснэ. */
  ledgerLimit: number = CUSTOMER_LEDGER_LIMIT,
): Promise<{
  profile: ProfileRow & { sms_marketing_opt_out_at?: string | null };
  orders: OrderRow[];
  ledger: CustomerLedgerRow[];
  /** `CUSTOMER_LEDGER_LIMIT`-ээс олон мөр бий — хуудас «сүүлийн N» гэж хэлнэ. */
  ledgerHasMore: boolean;
  /** Түүхийг уншиж чадсангүй — хоосон түүхээс ялгаж харуулна. */
  ledgerFailed: boolean;
} | null> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  const profile = data as ProfileRow | null;
  if (!profile) return null;

  const [{ data: orders }, { data: ledgerData, error: ledgerError }] =
    await Promise.all([
      supabase
        .from("orders")
        .select("*")
        .eq("user_id", id)
        .order("created_at", { ascending: false }),
      supabase
        .from("loyalty_ledger")
        .select(
          "id, delta, reason, created_at, released, order:orders(id, order_no, order_type), gift_card_id, actor:profiles!loyalty_ledger_actor_fkey(full_name), note",
        )
        .eq("user_id", id)
        // Хоёр дахь цуцлалтыг no-op болгох 0-тэй cancel_reverse мөрийг алгасна.
        .neq("delta", 0)
        .order("created_at", { ascending: false })
        // +1: илүү мөр байгаа эсэхийг мэдэхийн тулд.
        .limit(ledgerLimit + 1),
    ]);
  if (ledgerError) console.error("customer ledger", ledgerError.message);
  const fetched =
    (ledgerData as unknown as
      | (Omit<CustomerLedgerRow, "gift_card"> & {
          gift_card_id: string | null;
        })[]
      | null) ?? [];
  const ledgerHasMore = fetched.length > ledgerLimit;
  const rows = fetched.slice(0, ledgerLimit);

  // `gift_cards`-д authenticated эрх байхгүй (код нууц) — embed хийвэл бүх
  // query «permission denied» болж түүх бүхэлдээ алга болдог. Кодыг ажилтан
  // мөн эсэхийг шалгаад service role-оор тусад нь уншина.
  const cardIds = [
    ...new Set(rows.map((r) => r.gift_card_id).filter((v): v is string => !!v)),
  ];
  const codes = new Map<string, string>();
  if (cardIds.length > 0 && (await getStaffUser())) {
    const { data: cards } = (await createAdminClient()
      ?.from("gift_cards")
      .select("id, code")
      .in("id", cardIds)) ?? { data: null };
    for (const c of (cards as { id: string; code: string }[] | null) ?? [])
      codes.set(c.id, c.code);
  }

  return {
    profile,
    orders: (orders as OrderRow[] | null) ?? [],
    ledgerHasMore,
    ledgerFailed: Boolean(ledgerError),
    ledger: rows.map(({ gift_card_id, ...r }) => {
      const code = gift_card_id ? codes.get(gift_card_id) : undefined;
      return { ...r, gift_card: code ? { code } : null };
    }),
  };
}

/** Rows per page on the promotions list. */
export const COUPONS_PER_PAGE = 50;
/** Most customers one name/phone search may match into the coupon filter. */
const COUPON_OWNER_SEARCH_LIMIT = 200;

export interface CouponPage {
  rows: CouponRow[];
  /** Matching rows across all pages; null in demo mode. */
  total: number | null;
  /** Per-tab count under the current status filter (search ignored). */
  counts: Record<CouponTab, number> | null;
  /** Owners of the personal coupons on this page, for their names. */
  owners: CustomerOption[];
  /** `campaign_id` → campaign name, for the coupons on this page (0135). */
  campaignNames: Record<string, string>;
}

/**
 * One tab of the promotions list: filtered by origin (`tab`), status and a
 * search that matches the code or the owner's name/phone.
 */
export async function getCouponPage({
  tab,
  status,
  q,
  page = 0,
  origin = "all",
}: {
  tab: CouponTab;
  status: CouponStatusFilter;
  q?: string;
  page?: number;
  /** «Хувийн» табын эх сурвалжийн шүүлт. */
  origin?: PersonalOrigin;
}): Promise<CouponPage> {
  const supabase = await createClient();
  if (!supabase) {
    return {
      rows: [],
      total: null,
      counts: null,
      owners: [],
      campaignNames: {},
    };
  }
  const now = new Date().toISOString();

  const base = supabase.from("coupons").select("*", { count: "exact" });
  let query = (
    filterCoupons(
      base as unknown as CouponFilterQuery,
      tab,
      status,
      now,
      origin,
    ) as unknown as typeof base
  )
    .order("created_at", { ascending: false })
    .range(page * COUPONS_PER_PAGE, (page + 1) * COUPONS_PER_PAGE - 1);

  const term = q?.trim().replace(/["\\%,()]/gu, "") ?? "";
  if (term) {
    const clauses = [`code.ilike."%${term}%"`];
    // A public code has no owner, so only its code can match.
    if (tab !== "code") {
      const owners = await getCustomerOptions({
        q: term,
        limit: COUPON_OWNER_SEARCH_LIMIT,
      });
      if (owners.length) {
        clauses.push(`user_id.in.(${owners.map((o) => o.id).join(",")})`);
      }
    }
    query = query.or(clauses.join(","));
  }

  const [{ data, count }, ...tabCounts] = await Promise.all([
    query,
    ...COUPON_TABS.map((t) => {
      const head = supabase
        .from("coupons")
        .select("id", { count: "exact", head: true });
      return filterCoupons(
        head as unknown as CouponFilterQuery,
        t,
        status,
        now,
      ) as unknown as typeof head;
    }),
  ]);
  const rows = (data as CouponRow[] | null) ?? [];
  const counts = Object.fromEntries(
    COUPON_TABS.map((t, i) => [t, tabCounts[i].count ?? 0]),
  ) as Record<CouponTab, number>;
  const campaignIds = [
    ...new Set(rows.flatMap((c) => (c.campaign_id ? [c.campaign_id] : []))),
  ];
  const [owners, campaignsRes] = await Promise.all([
    getCustomerOptions({
      ids: rows.flatMap((c) => (c.user_id ? [c.user_id] : [])),
    }),
    campaignIds.length
      ? supabase.from("campaigns").select("id, name").in("id", campaignIds)
      : Promise.resolve({ data: [] }),
  ]);
  const campaignNames = Object.fromEntries(
    ((campaignsRes.data as { id: string; name: string }[] | null) ?? []).map(
      (c) => [c.id, c.name],
    ),
  );
  return { rows, total: count ?? 0, counts, owners, campaignNames };
}

/** The stored `settings.coupons` value — the automatic reward tiers. */
export async function getCouponSettings(): Promise<unknown> {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("settings")
    .select("value")
    .eq("key", "coupons")
    .maybeSingle();
  return (data as { value: unknown } | null)?.value ?? null;
}

/**
 * Тайлангийн хугацааны муж.
 *
 * `from` / `to` нь URL-д байдаг `YYYY-MM-DDTHH:mm` (UB хананы цаг) — хоёулаа
 * `undefined` бол «бүх цаг үе», өөрөөр хэлбэл 0074-өөс өмнөх зан төлөв.
 */
export interface ReportRange {
  from?: string;
  to?: string;
}

export interface ReportData {
  /**
   * Мөнгөний тоо (0111): цэвэр борлуулалт, ашиг ба тэдгээрийн задаргаа.
   * Томьёо нь `features/admin/lib/report-finance.ts`-ийн тайлбарт.
   */
  finance: ReportFinance;
  topProducts: { name: string; brand: string; qty: number; revenue: number }[];
  topBrands: { brand: string; revenue: number }[];
  /** Захиалгын төлвийн тоо — мужид хамаарна. */
  statusCounts: Partial<Record<OrderStatus, number>>;
  /**
   * Төлөгдсөн борлуулалт хугацааны хэрчмээр, шинэ нь түрүүлж. `bucket` нь
   * `series.bucket`-ээс шалтгаалж `YYYY-MM` эсвэл `YYYY-MM-DD`.
   */
  series: {
    bucket: string;
    revenue: number;
    orders: number;
    /** Тэр хэрчимд эх савнаас гарсан мл. */
    ml: number;
  }[];
  /** Графикийн бүлэглэлт — мужийн уртаас гарна. */
  bucket: "day" | "month";
  /** «Нэмэлт бараа» (0156) — туг хаалттай бол хоосон. */
  extras: ReportExtraCategory[];
  vials: ReportVial[];
}

export async function getReportData(
  range: ReportRange = {},
  /** `extras_shop` / `vial_inventory` нээлттэй үед л хэсгийг уншина. */
  opts: { extras?: boolean; vials?: boolean } = {},
): Promise<ReportData> {
  const supabase = await createClient();
  const bucket = seriesBucket(range.from, range.to);
  const empty: ReportData = {
    finance: EMPTY_FINANCE,
    topProducts: [],
    topBrands: [],
    statusCounts: {},
    series: [],
    bucket,
    extras: [],
    vials: [],
  };
  if (!supabase) return empty;

  // Every figure below is a SQL aggregate (0046, мужаар 0074). Summing these
  // in JS meant fetching every paid order_item, every order, every product
  // price and every restock row — each capped by a `.limit()` or by
  // PostgREST's db-max-rows, so the profit the shop plans on was silently
  // wrong past the cap.
  //
  // Цагийн бүс: багана нь `timestamptz` тул UB хананы цагийг `+08:00`-оор
  // тогтооно (`ubIso`) — серверийн бүс шийдвэл «энэ сар» 8 цагаар гулсана.
  // Дээд хил exclusive (0111): `to`-гийн минут бүтнээрээ мужид орно.
  const p_from = ubIso(range.from) ?? null;
  const p_to = ubIsoEnd(range.to) ?? null;
  const p_qpay_pct = QPAY_FEE_PCT;

  const [
    { data: totals, error: totalsError },
    { data: series },
    { data: products },
    { data: brands },
    { data: statuses },
    { data: extraRows },
    { data: vialRows },
    { data: vialSettings },
  ] = await Promise.all([
    callRpc<FinanceRow[]>(supabase, "admin_report_finance", {
      p_from,
      p_to,
      p_qpay_pct,
    }),
    callRpc<{ bucket: string; revenue: number; orders: number; ml: number }[]>(
      supabase,
      "admin_report_series",
      { p_from, p_to, p_bucket: bucket, p_qpay_pct },
    ),
    callRpc<{ name: string; brand: string; qty: number; revenue: number }[]>(
      supabase,
      "admin_report_top_products",
      { p_limit: 10, p_from, p_to },
    ),
    callRpc<{ brand: string; revenue: number }[]>(
      supabase,
      "admin_report_top_brands",
      { p_from, p_to },
    ),
    callRpc<{ status: OrderStatus; count: number }[]>(
      supabase,
      "admin_report_status",
      { p_from, p_to },
    ),
    opts.extras
      ? callRpc<
          {
            category_slug: string;
            category_name: string;
            sales: number;
            sold_qty: number;
            purchases: number;
            purchased_qty: number;
          }[]
        >(supabase, "admin_report_extras", { p_from, p_to })
      : Promise.resolve({ data: null }),
    opts.vials
      ? callRpc<
          {
            vial_id: string;
            style: ReportVial["style"];
            ml: number;
            purchased_qty: number;
            purchases: number;
            used_perfume: number;
            used_gift: number;
            sold_standalone: number;
            on_hand: number | null;
            reserved: number;
          }[]
        >(supabase, "admin_report_vials", { p_from, p_to })
      : Promise.resolve({ data: null }),
    // «Бага» босго ба идэвх нь RPC-д байхгүй — савны хүснэгтээс шууд.
    opts.vials
      ? supabase.from("vials").select("id, low_threshold, is_active")
      : Promise.resolve({ data: null }),
  ]);
  const vialSetting = new Map(
    (
      (vialSettings as
        | { id: string; low_threshold: number; is_active: boolean }[]
        | null) ?? []
    ).map((v) => [v.id, v]),
  );

  const t = totals?.[0];
  if (!t) {
    // Чимээгүй «0₮» харуулах нь буруу тооноос ч дор — цалин, ашиг хоёулаа
    // үүнээс шийдэгдэнэ. Алдааг Sentry-д, хуудсанд хоосон төлөв.
    if (totalsError) Sentry.captureException(new Error(totalsError.message));
    return empty;
  }

  const statusCounts: Partial<Record<OrderStatus, number>> = {};
  for (const row of statuses ?? []) {
    statusCounts[row.status] = Number(row.count);
  }

  return {
    finance: financeFromRow(t),
    topProducts: products ?? [],
    topBrands: brands ?? [],
    statusCounts,
    series: series ?? [],
    bucket,
    extras: (extraRows ?? []).map((r) => ({
      slug: r.category_slug,
      name: r.category_name,
      sales: Number(r.sales),
      soldQty: Number(r.sold_qty),
      purchases: Number(r.purchases),
      purchasedQty: Number(r.purchased_qty),
    })),
    vials: (vialRows ?? []).map((r) => ({
      id: r.vial_id,
      style: r.style,
      ml: r.ml,
      purchasedQty: Number(r.purchased_qty),
      purchases: Number(r.purchases),
      usedPerfume: Number(r.used_perfume),
      usedGift: Number(r.used_gift),
      soldStandalone: Number(r.sold_standalone),
      onHand: r.on_hand,
      reserved: r.reserved,
      lowThreshold: vialSetting.get(r.vial_id)?.low_threshold ?? 0,
      isActive: vialSetting.get(r.vial_id)?.is_active ?? true,
    })),
  };
}

/** Нэг захиалга нэг бараанаас хэдэн мл түгжсэн бэ (`admin_reserved_ml`). */
export interface ReservedOrder {
  orderId: string;
  orderNo: string;
  status: OrderStatus;
  contactName: string;
  contactPhone: string;
  createdAt: string;
  /** null = нөөц хугацаагүй (жишээ нь оператор гараар баталгаажуулсан). */
  reserveExpiresAt: string | null;
  deliverOn: string | null;
  ml: number;
  /** Захиалгад энэ бараанаас бэлгийн 1мл мөр байгаа эсэх. */
  hasGift: boolean;
  /**
   * Нөөцийн хугацаа өнгөрсөн эсэх — САН өөрөө шийдсэн (`now()`).
   * Вэб серверийн цагаар бодвол хоёр цаг зөрөх боломжтой.
   */
  isExpired: boolean;
}

export interface ReservedProduct {
  productId: string;
  name: string;
  brand: string;
  isActive: boolean;
  /** 0125 — `isActive=false` нь «Нуусан» ба «Тун удахгүй» хоёуланг хамардаг. */
  status: ProductStatus;
  /** `inventory.reserved_ml` — тоолуур өөрөө. */
  reservedMl: number;
  /** Нээлттэй захиалгуудаас тоолсон дүн. `reservedMl`-тэй тэнцүү байх ёстой. */
  accountedMl: number;
  onHandMl: number;
  availableMl: number;
  /** Хугацаа нь дууссан нөөцийн тоо. */
  expiredCount: number;
  orders: ReservedOrder[];
}

/**
 * Түгжигдсэн мл ямар захиалганд байгааг бараа бүрээр (0075).
 *
 * `p_product` өгвөл зөвхөн тэр бараа. Нөөц барьж буй захиалгын
 * тодорхойлолт нь migration-ийн толгойд бичигдсэн: төлөгдөөгүй ба
 * цуцлагдаагүй.
 */
export async function getReservedMl(
  productId?: string,
): Promise<ReservedProduct[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await callRpc<
    {
      product_id: string;
      product_name: string;
      brand: string;
      is_active: boolean;
      reserved_ml: number;
      accounted_ml: number;
      on_hand_ml: number;
      available_ml: number;
      order_count: number;
      expired_count: number;
      orders: {
        order_id: string;
        order_no: string;
        status: OrderStatus;
        contact_name: string;
        contact_phone: string;
        created_at: string;
        reserve_expires_at: string | null;
        deliver_on: string | null;
        ml: number;
        has_gift: boolean;
        is_expired: boolean;
      }[];
    }[]
  >(supabase, "admin_reserved_ml", { p_product: productId ?? null });

  if (error) {
    Sentry.captureException(
      new Error(`admin_reserved_ml failed: ${error.message}`),
    );
    return [];
  }

  // RPC (0075) нь зөвхөн `is_active` буцаадаг — төлөвийг тусад нь авна.
  // Олдохгүй бол `is_active`-аас таана: хуудас бүтэн унахаас дээр.
  const ids = (data ?? []).map((r) => r.product_id);
  const { data: statusRows } = ids.length
    ? await supabase.from("products").select("id, status").in("id", ids)
    : { data: [] };
  const statusById = new Map(
    ((statusRows as { id: string; status: ProductStatus }[] | null) ?? []).map(
      (p) => [p.id, p.status],
    ),
  );

  return (data ?? []).map((r) => ({
    productId: r.product_id,
    name: r.product_name,
    brand: r.brand,
    isActive: r.is_active,
    status: statusById.get(r.product_id) ?? (r.is_active ? "active" : "hidden"),
    reservedMl: Number(r.reserved_ml),
    accountedMl: Number(r.accounted_ml),
    onHandMl: Number(r.on_hand_ml),
    availableMl: Number(r.available_ml),
    expiredCount: Number(r.expired_count),
    orders: (r.orders ?? []).map((o) => ({
      orderId: o.order_id,
      orderNo: o.order_no,
      status: o.status,
      contactName: o.contact_name,
      contactPhone: o.contact_phone,
      createdAt: o.created_at,
      reserveExpiresAt: o.reserve_expires_at,
      deliverOn: o.deliver_on,
      ml: Number(o.ml),
      hasGift: o.has_gift,
      isExpired: o.is_expired,
    })),
  }));
}

/** A home rail as the admin edits it — product ids only, in their order. */
export interface AdminHomeSection extends HomeSectionRow {
  productIds: string[];
}

export async function getAllHomeSections(): Promise<AdminHomeSection[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("home_sections")
    .select("*, home_section_products ( product_id, sort_order )")
    .order("sort_order", { ascending: true });

  return (
    (data as unknown as
      | (HomeSectionRow & {
          home_section_products: { product_id: string; sort_order: number }[];
        })[]
      | null) ?? []
  ).map((row) => ({
    ...row,
    productIds: [...row.home_section_products]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((p) => p.product_id),
  }));
}

export async function getAllFaqs(): Promise<FaqRow[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("faqs")
    .select("*")
    .order("sort_order", { ascending: true });
  return (data as FaqRow[] | null) ?? [];
}

export async function getAllBlogPosts(): Promise<BlogPostRow[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("blog_posts")
    .select("*")
    .order("published_at", { ascending: false });
  return (data as BlogPostRow[] | null) ?? [];
}

/** Tunables behind the lucky wheel — `settings.spin` (0053). */
export interface WheelSettings {
  enabled: boolean;
  freeSpinHours: number;
  spinCost: number;
  /** One spin per this many ₮ of an order's goods total; 0 = off (0129). */
  orderSpinStep: number;
  monthlyPointCap: number;
  rareCouponPerMonth: number;
  couponValidDays: number;
  singleActiveCoupon: boolean;
  /** Гранд шагналын хоёр багц (0165) — `collections.id`, сонгоогүй бол null. */
  grandBundles: { male: string | null; female: string | null };
  /** Хожсоноос хойш бодит шагналаа авах хоног (0165, бараанд ч — 0170). */
  bundleClaimDays: number;
  /** «Хоосон» дээр буухад гарах зөвлөгөө (0170). */
  missTips: MissTip[];
}

export const WHEEL_SETTINGS_DEFAULTS: WheelSettings = {
  enabled: true,
  freeSpinHours: 24,
  spinCost: 1000,
  orderSpinStep: 100_000,
  // 0 = хязгааргүй. Клиент 2026-09-07-д хоёр тагийг цуцаллаа: «магадлал нь
  // таарсан бол хэдэн ч удаа хожиж болно» (0067, docs §5).
  monthlyPointCap: 0,
  rareCouponPerMonth: 0,
  couponValidDays: 30,
  // Клиент 2026-09-07-д цуцаллаа: купон хуримтлагдана (0066, docs §0 №1).
  singleActiveCoupon: false,
  grandBundles: { male: null, female: null },
  bundleClaimDays: 60,
  missTips: [],
};

/** One physical prize as the admin follows it from win to doorstep (0165/0170). */
export interface GrandAdminRow {
  id: string;
  kind: "bundle" | "product";
  label: string;
  customer: string;
  phone: string | null;
  wonAt: string;
  expiresAt: string | null;
  state: GrandPrizeState;
  bundleName: string | null;
  gender: "male" | "female" | null;
  /** `product` prize: «Brand Name» and its size. */
  productName: string | null;
  ml: number | null;
  orderId: string | null;
  orderNo: string | null;
  /** Хэрэглэгчийн хуудас руу холбох. */
  userId: string;
  /** Эргүүлэлтийн эрх: үнэгүй / V point-оор / захиалгаас (0129). */
  spinType: "free" | "paid" | "order";
  pointsSpent: number;
  /** `order` эрхийг өгсөн захиалга. */
  creditOrderId: string | null;
  creditOrderNo: string | null;
}

/** A base bundle the admin can offer as the grand prize. */
export interface GrandBundleChoice {
  id: string;
  name: string;
  gender: string;
  /** Every member pourable at 2ml right now. */
  available: boolean;
  /** The bundle's 2ml catalogue price — what the prize is worth. */
  price: number;
}

/** Which spins the wheel's report counts (0170). */
export interface WheelReportFilter {
  /** `YYYY-MM-DDTHH:mm`, UB wall time — the report page's URL contract. */
  from?: string;
  to?: string;
  type?: SpinType;
}

/**
 * One prize in the report — every spin that landed on it, grouped by what
 * was won (kind, value, label), so a prize spread over several wedges, or
 * since removed, is still one row (`spin_wheel_prize_report`).
 */
export interface WheelPrizeReportRow {
  kind: SpinPrizeKind;
  value: number;
  label: string;
  tier: SpinTier;
  count: number;
  couponsIssued: number;
  /** Redeemed on an order that was not cancelled. */
  couponsUsed: number;
  /** Never used and past its date (or switched off). */
  couponsExpired: number;
  /** Never used and still valid. */
  couponsOpen: number;
  /** ₮ the coupons took off orders that were not cancelled. */
  discount: number;
  physicalWaiting: number;
  physicalInOrder: number;
  physicalDelivered: number;
  physicalExpired: number;
}

export interface WheelReport {
  spins: number;
  freeSpins: number;
  orderSpins: number;
  paidSpins: number;
  /** Spins that landed on «Хоосон». */
  misses: number;
  pointsAwarded: number;
  pointsSpent: number;
  /** Order credits issued in the window, cancelled orders excluded. */
  orderSpinsGranted: number;
  prizes: WheelPrizeReportRow[];
}

const EMPTY_REPORT: WheelReport = {
  spins: 0,
  freeSpins: 0,
  orderSpins: 0,
  paidSpins: 0,
  misses: 0,
  pointsAwarded: 0,
  pointsSpent: 0,
  orderSpinsGranted: 0,
  prizes: [],
};

/**
 * The wheel's prize page: the segments with their odds, the tunables, the
 * bundles the grand prize may offer and the products already on the wheel
 * (docs/lucky-wheel.md §11). Staff RLS gates the prize table, so this is the
 * cookie-bound client, not the service role.
 */
export async function getWheelAdmin(): Promise<{
  prizes: SpinWheelPrizeRow[];
  settings: WheelSettings;
  bundleChoices: GrandBundleChoice[];
  /** Products already on the wheel, then the picker's first page. */
  productOptions: ProductOption[];
}> {
  const supabase = await createClient();
  if (!supabase) {
    return {
      prizes: [],
      settings: WHEEL_SETTINGS_DEFAULTS,
      bundleChoices: [],
      productOptions: [],
    };
  }

  const [prizesRes, settingRes, collections, firstPage] = await Promise.all([
    supabase.from("spin_wheel_prizes").select("*").order("slot"),
    supabase.from("settings").select("value").eq("key", "spin").maybeSingle(),
    getBaseCollections(),
    getProductOptions(),
  ]);

  const prizes = (prizesRes.data as SpinWheelPrizeRow[] | null) ?? [];
  const onWheel = [
    ...new Set(
      prizes.map((p) => p.product_id).filter((id): id is string => !!id),
    ),
  ];
  const chosen = await getProductOptions({ ids: onWheel });
  const stored = (settingRes.data as { value?: Partial<WheelSettings> } | null)
    ?.value;
  return {
    prizes,
    settings: {
      ...WHEEL_SETTINGS_DEFAULTS,
      ...(stored ?? {}),
      grandBundles: {
        ...WHEEL_SETTINGS_DEFAULTS.grandBundles,
        ...(stored?.grandBundles ?? {}),
      },
      missTips: Array.isArray(stored?.missTips) ? stored.missTips : [],
    },
    bundleChoices: collections.map((c) => ({
      id: c.id,
      name: c.name,
      gender: c.gender,
      available: c.availableMls.includes(GRAND_BUNDLE_ML),
      price: c.prices.find((p) => p.ml === GRAND_BUNDLE_ML)?.price ?? 0,
    })),
    productOptions: [
      ...chosen,
      ...firstPage.filter((p) => !onWheel.includes(p.id)),
    ],
  };
}

/** How the wheel paid out for `filter` (0170, `spin_wheel_prize_report`). */
export async function getWheelReport(
  filter: WheelReportFilter = {},
): Promise<WheelReport> {
  const supabase = await createClient();
  if (!supabase) return EMPTY_REPORT;
  const { data } = await callRpc<WheelReport & { error?: string }>(
    supabase,
    "spin_wheel_prize_report",
    {
      p_from: ubIso(filter.from) ?? null,
      p_to: ubIsoEnd(filter.to) ?? null,
      p_type: filter.type ?? null,
    },
  );
  return data && !data.error ? { ...EMPTY_REPORT, ...data } : EMPTY_REPORT;
}

/** Every physical prize, for the wheel's «Бодит шагнал» page. */
export async function getWheelPhysicalPrizes(): Promise<GrandAdminRow[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  return getGrandAdminRows(supabase);
}

/**
 * Every physical prize (grand bundle, product), newest first, with where it
 * is (0165/0170). Staff RLS reads spins, profiles and orders, so this stays
 * on the cookie-bound client.
 */
async function getGrandAdminRows(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
): Promise<GrandAdminRow[]> {
  const { data } = await supabase
    .from("spin_wheel_spins")
    .select(
      "id, kind, label, user_id, created_at, expires_at, bundle_collection_id, bundle_gender, claim_order_id, fulfilled_at, ml, spin_type, points_spent, credit_order_id, collections:bundle_collection_id(name), products:product_id(name, brand), orders:claim_order_id(order_no), credit:credit_order_id(order_no)",
    )
    .in("kind", ["bundle", "product"])
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = (data ?? []) as unknown as {
    id: string;
    kind: "bundle" | "product";
    label: string;
    user_id: string;
    created_at: string;
    expires_at: string | null;
    bundle_collection_id: string | null;
    bundle_gender: "male" | "female" | null;
    claim_order_id: string | null;
    fulfilled_at: string | null;
    ml: number | null;
    collections: { name: string } | null;
    products: { name: string; brand: string } | null;
    orders: { order_no: string } | null;
    spin_type: "free" | "paid" | "order";
    points_spent: number;
    credit_order_id: string | null;
    credit: { order_no: string } | null;
  }[];
  if (rows.length === 0) return [];

  const { data: people } = await supabase
    .from("profiles")
    .select("id, full_name, phone")
    .in("id", [...new Set(rows.map((r) => r.user_id))]);
  const byId = new Map(
    (
      (people ?? []) as {
        id: string;
        full_name: string | null;
        phone: string | null;
      }[]
    ).map((p) => [p.id, p]),
  );
  const now = new Date();
  return rows.map((r) => {
    const p = byId.get(r.user_id);
    return {
      id: r.id,
      kind: r.kind,
      label: r.label,
      customer: p?.full_name?.trim() || "Хэрэглэгч",
      phone: p?.phone ?? null,
      wonAt: r.created_at,
      expiresAt: r.expires_at,
      state: grandPrizeState(r, now),
      bundleName: r.collections?.name ?? null,
      gender: r.bundle_gender,
      productName: r.products
        ? `${r.products.brand} ${r.products.name}`.trim()
        : null,
      ml: r.ml,
      orderId: r.claim_order_id,
      orderNo: r.orders?.order_no ?? null,
      userId: r.user_id,
      spinType: r.spin_type,
      pointsSpent: r.points_spent,
      creditOrderId: r.credit_order_id,
      creditOrderNo: r.credit?.order_no ?? null,
    };
  });
}

// ── Савны нөөц (0095) ───────────────────────────────────────────────────────

/** Нэг өнгө (хүйс) × хэмжээний хоосон савны төлөв. */
export interface BottleStockCell {
  gender: Gender;
  ml: number;
  isActive: boolean;
  note: string;
  updatedAt: string | null;
  updatedByName: string | null;
  /** Тэр хэмжээгээрээ зарагдаж буй идэвхтэй барааны тоо. */
  productCount: number;
  /** Түгжээнээс чөлөөлсөн бараа/хэмжээний тоо. */
  overrideCount: number;
}

/** Түгжээнээс чөлөөлсөн нэг мөр — админд жагсаалтаар харагдана. */
export interface BottleOverrideRow {
  productId: string;
  name: string;
  brand: string;
  gender: Gender;
  ml: number;
}

export interface BottleStockData {
  cells: BottleStockCell[];
  overrides: BottleOverrideRow[];
  /** 0095 ажиллаагүй бол хуудас тайлбар харуулна. */
  migrated: boolean;
  /**
   * Нөлөөллийн тоо (`productCount` / `overrideCount`) найдвартай уншигдсан
   * эсэх. Уншилт унасан, эсвэл таазанд хүрсэн бол UI тоо харуулахын оронд
   * «—» гаргана: «0 бараа хөндөгдөнө» гэж худал хэлбэл админ сав хаахдаа
   * үр дагаврыг нь дутуу үнэлнэ.
   */
  countsReady: boolean;
}

/**
 * Нэг уншилтаар авах variant-ийн дээд тоо. PostgREST өөрөө ч мөрийг таслах
 * тул тааз нь ИЛ байх ёстой — чимээгүй дутуу тоо нь тоо огт байхгүйгээс муу.
 */
export const BOTTLE_VARIANTS_CAP = 5000;

interface DbBottleRow {
  gender: Gender;
  ml: number;
  is_active: boolean;
  note: string | null;
  updated_at: string | null;
  profiles:
    | { full_name: string | null }
    | { full_name: string | null }[]
    | null;
}

interface DbVariantRow {
  ml: number;
  is_active: boolean;
  bottle_override: boolean | null;
  products:
    | {
        id: string;
        name: string;
        brand: string;
        gender: Gender;
        is_active: boolean;
      }
    | {
        id: string;
        name: string;
        brand: string;
        gender: Gender;
        is_active: boolean;
      }[]
    | null;
}

function one<T>(v: T | T[] | null): T | null {
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

/**
 * Савны нөөцийн хуудасны бүх өгөгдөл.
 *
 * Нөлөөллийн тоог 12 удаагийн RPC-ээр биш, НЭГ уншилтаас бодов: админ
 * унтраалга дарахаасаа өмнө «хэдэн бараа хөндөгдөх вэ» гэдгийг хүснэгт дээрээ
 * шууд харах ёстой (дарсны дараа биш).
 */
export async function getBottleStock(): Promise<BottleStockData> {
  const empty: BottleStockData = {
    cells: [],
    overrides: [],
    migrated: false,
    countsReady: false,
  };
  const supabase = await createClient();
  if (!supabase) return empty;

  const [stockRes, variantRes] = await Promise.all([
    supabase
      .from("bottle_stock")
      .select("gender, ml, is_active, note, updated_at, profiles(full_name)")
      .order("ml"),
    supabase
      .from("product_variants")
      .select(
        "ml, is_active, bottle_override, products(id, name, brand, gender, is_active)",
      )
      .limit(BOTTLE_VARIANTS_CAP),
  ]);

  // 0095 ажиллаагүй сан дээр админ хуудас унах ёсгүй — тайлбартай хоосон
  // байдлаар буцна.
  if (stockRes.error || !stockRes.data) return empty;

  const variants = (variantRes.data as DbVariantRow[] | null) ?? [];
  // Уншилт унасан, эсвэл тааз дүүрсэн бол тоонууд бүрэн БИШ.
  const countsReady =
    !variantRes.error && variants.length < BOTTLE_VARIANTS_CAP;
  const productCount = new Map<string, number>();
  const overrideCount = new Map<string, number>();
  const overrides: BottleOverrideRow[] = [];
  for (const v of variants) {
    const p = one(v.products);
    if (!p) continue;
    const key = `${p.gender}:${v.ml}`;
    if (p.is_active && v.is_active) {
      productCount.set(key, (productCount.get(key) ?? 0) + 1);
    }
    if (v.bottle_override) {
      overrideCount.set(key, (overrideCount.get(key) ?? 0) + 1);
      overrides.push({
        productId: p.id,
        name: p.name,
        brand: p.brand,
        gender: p.gender,
        ml: v.ml,
      });
    }
  }
  overrides.sort((a, b) => a.ml - b.ml || a.name.localeCompare(b.name));

  const cells = (stockRes.data as DbBottleRow[]).map((r) => {
    const key = `${r.gender}:${r.ml}`;
    return {
      gender: r.gender,
      ml: r.ml,
      isActive: r.is_active,
      note: r.note ?? "",
      updatedAt: r.updated_at,
      updatedByName: one(r.profiles)?.full_name ?? null,
      productCount: productCount.get(key) ?? 0,
      overrideCount: overrideCount.get(key) ?? 0,
    };
  });

  return { cells, overrides, migrated: true, countsReady };
}

export interface FeatureFlagRow {
  key: FeatureFlag;
  label: string;
  description: string;
  enabled: boolean;
  updatedAt: string | null;
  updatedByName: string | null;
  /** Тогтворжсон эсвэл болиулсан — хураагдсан бүлэгт харуулна. */
  settled: boolean;
}

/**
 * Feature flag (0133) — кодонд бүртгэлтэй (`FEATURE_FLAGS`) туг бүр нэг мөр,
 * шинээр бүртгэгдсэн нь эхэндээ.
 * Сангийн мөр байхгүй бол унтраалттай гэж харуулна (`feature_enabled()`-тэй
 * адил fail closed). `migrated = false` бол 0133 ажиллаагүй.
 */
export async function getFeatureFlagRows(): Promise<{
  rows: FeatureFlagRow[];
  migrated: boolean;
}> {
  const keys = (Object.keys(FEATURE_FLAG_META) as FeatureFlag[]).reverse();
  const now = Date.now();
  const supabase = await createClient();
  const { data, error } = supabase
    ? await supabase
        .from("feature_flags")
        .select("key, enabled, updated_at, profiles(full_name)")
    : { data: null, error: null };

  type Db = {
    key: string;
    enabled: boolean;
    updated_at: string;
    profiles:
      | { full_name: string | null }
      | { full_name: string | null }[]
      | null;
  };
  const byKey = new Map(((data as Db[] | null) ?? []).map((r) => [r.key, r]));

  return {
    migrated: !!supabase && !error,
    rows: keys.map((key) => {
      const r = byKey.get(key);
      const meta: FeatureFlagMeta = FEATURE_FLAG_META[key];
      const enabled = r?.enabled ?? false;
      const updatedAt = r?.updated_at ?? null;
      return {
        key,
        label: meta.label,
        description: meta.description,
        enabled,
        updatedAt,
        updatedByName: (r && one(r.profiles)?.full_name) ?? null,
        settled: isFlagSettled(
          { enabled, updatedAt, retired: meta.retired ?? false },
          now,
        ),
      };
    }),
  };
}
