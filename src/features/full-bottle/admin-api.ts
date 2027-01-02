import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  FbAdminData,
  FbLedgerEntry,
  FbLedgerKind,
  FbOffering,
  FbParticipant,
  FbPosition,
  FbPositionStatus,
  FbPriceChange,
  FbSale,
  FbSealedVariant,
} from "./types";

/**
 * Бүтэн үнэртний сангийн уншилт (0243). `fb_*` хүснэгт RLS-ээр бүрэн хаалттай
 * тул service client — хуудас өөрөө super_admin эсэхийг шалгасны дараа л
 * дуудна. Өгөгдөл цөөн (оролцогч хэдэн арав) тул нэг дор татаж, табуудыг
 * клиент дээр шүүнэ.
 */

/** Дууссан/цуцлагдсан оролцоо, борлуулалт, гүйлгээний хэдэн мөрийг авах. */
const HISTORY_LIMIT = 2000;

const EMPTY: FbAdminData = {
  participants: [],
  offerings: [],
  positions: [],
  sales: [],
  ledger: [],
  priceHistory: [],
  variants: [],
  totals: {},
};

interface ParticipantRow {
  id: string;
  name: string;
  phone: string | null;
  note: string | null;
  balance: number;
  is_active: boolean;
  created_at: string;
}

interface OfferingRow {
  id: string;
  name: string;
  size_ml: number | null;
  price: number | null;
  profit_bp: number;
  lead_days_min: number | null;
  lead_days_max: number | null;
  extra_variant_id: string | null;
  linked_at: string | null;
  is_active: boolean;
  sort: number;
}

interface PositionRow {
  id: string;
  seq: number;
  offering_id: string;
  participant_id: string;
  principal: number;
  profit_bp: number;
  status: FbPositionStatus;
  source_position_id: string | null;
  created_at: string;
  ordered_at: string | null;
  sold_at: string | null;
}

interface SaleRow {
  id: string;
  offering_id: string;
  position_id: string | null;
  sold_price: number;
  principal: number;
  profit: number;
  reinvested_position_id: string | null;
  source: "order" | "manual";
  note: string | null;
  sold_at: string;
  fb_positions: { participant_id: string } | null;
  order_items: { orders: { order_no: string } | null } | null;
}

interface LedgerRow {
  id: number;
  participant_id: string;
  kind: FbLedgerKind;
  amount: number;
  balance_after: number;
  position_id: string | null;
  note: string | null;
  created_at: string;
}

const toParticipant = (r: ParticipantRow): FbParticipant => ({
  id: r.id,
  name: r.name,
  phone: r.phone,
  note: r.note,
  balance: r.balance,
  isActive: r.is_active,
  createdAt: r.created_at,
});

/**
 * Нэр, хэмжээ, үнэ, зураг нь сайтын хувилбараас — SQL `fb_offering_price()`-тэй
 * ижил дүрэм: холбоос тасарсан бол сүүлд хадгалсан утга.
 */
const toOffering = (
  r: OfferingRow,
  variants: Map<string, FbSealedVariant>,
): FbOffering => {
  const v = r.extra_variant_id
    ? (variants.get(r.extra_variant_id) ?? null)
    : null;
  return {
    id: r.id,
    name: v?.name ?? r.name,
    brand: v?.brand ?? null,
    sizeMl: v ? v.sizeMl : r.size_ml,
    price: v?.price ?? r.price ?? 0,
    imageUrl: v?.imageUrl ?? null,
    profitBp: r.profit_bp,
    leadDaysMin: r.lead_days_min,
    leadDaysMax: r.lead_days_max,
    extraVariantId: r.extra_variant_id,
    variant: v,
    linkedAt: r.linked_at,
    isActive: r.is_active,
    sort: r.sort,
  };
};

const toPosition = (r: PositionRow): FbPosition => ({
  id: r.id,
  seq: r.seq,
  offeringId: r.offering_id,
  participantId: r.participant_id,
  principal: r.principal,
  profitBp: r.profit_bp,
  status: r.status,
  reinvested: r.source_position_id != null,
  createdAt: r.created_at,
  orderedAt: r.ordered_at,
  soldAt: r.sold_at,
});

const toSale = (r: SaleRow): FbSale => ({
  id: r.id,
  offeringId: r.offering_id,
  positionId: r.position_id,
  participantId: r.fb_positions?.participant_id ?? null,
  soldPrice: r.sold_price,
  principal: r.principal,
  profit: r.profit,
  reinvested: r.reinvested_position_id != null,
  source: r.source,
  orderNo: r.order_items?.orders?.order_no ?? null,
  note: r.note,
  soldAt: r.sold_at,
});

const toLedger = (r: LedgerRow): FbLedgerEntry => ({
  id: r.id,
  participantId: r.participant_id,
  kind: r.kind,
  amount: r.amount,
  balanceAfter: r.balance_after,
  positionId: r.position_id,
  note: r.note,
  createdAt: r.created_at,
});

type Db = NonNullable<ReturnType<typeof createAdminClient>>;

interface SealedProductRow {
  id: string;
  name: string;
  status: FbSealedVariant["status"];
  images: string[] | null;
  attrs: Record<string, unknown> | null;
  product_id: string | null;
}

interface SealedVariantRow {
  id: string;
  extra_id: string;
  label: string;
  price: number;
  on_hand_qty: number;
  reserved_qty: number;
  is_active: boolean;
  removed_at: string | null;
  image_url: string | null;
}

/** `attrs.bottle_ml` (нэмэлт барааны «Шил» багана). */
function bottleMl(attrs: Record<string, unknown> | null): number | null {
  const v = attrs?.bottle_ml;
  return typeof v === "number" && v > 0 ? Math.round(v) : null;
}

/** Каталогт байхгүй бүтэн үнэртний брэнд (0230, `attrs.scent.brand`). */
function scentBrand(attrs: Record<string, unknown> | null): string | null {
  const scent = attrs?.scent;
  if (!scent || typeof scent !== "object") return null;
  const brand = (scent as { brand?: unknown }).brand;
  return typeof brand === "string" && brand.trim() ? brand.trim() : null;
}

/**
 * Сайтын бүтэн үнэртний бүх хувилбар (архивласан, хассан ч орно — холбогдсон
 * барааг харуулахад). 0238-ийн тодорхойлолт: ангилал `bottled` + горим
 * `local_quantity`. `selectable` нь шинэ бараанд сонгож болохыг заана.
 */
async function getSealedVariants(db: Db): Promise<FbSealedVariant[]> {
  const { data: cat } = await db
    .from("extra_categories")
    .select("id")
    .eq("slug", "bottled")
    .maybeSingle();
  if (!cat) return [];
  const { data: productData } = await db
    .from("extra_products")
    .select("id, name, status, images, attrs, product_id")
    .eq("category_id", (cat as { id: string }).id)
    .eq("inventory_mode", "local_quantity");
  const products = (productData ?? []) as SealedProductRow[];
  if (products.length === 0) return [];

  const perfumeIds = [
    ...new Set(
      products.map((p) => p.product_id).filter((v): v is string => !!v),
    ),
  ];
  const [variantRes, perfumeRes] = await Promise.all([
    db
      .from("extra_variants")
      .select(
        "id, extra_id, label, price, on_hand_qty, reserved_qty, is_active, removed_at, image_url",
      )
      .in(
        "extra_id",
        products.map((p) => p.id),
      )
      .order("sort"),
    perfumeIds.length
      ? db.from("products").select("id, brand").in("id", perfumeIds)
      : Promise.resolve({ data: [] }),
  ]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const brands = new Map(
    ((perfumeRes.data ?? []) as { id: string; brand: string }[]).map((p) => [
      p.id,
      p.brand,
    ]),
  );
  const rows = (variantRes.data ?? []) as SealedVariantRow[];
  const perProduct = new Map<string, number>();
  for (const v of rows) {
    if (!v.removed_at)
      perProduct.set(v.extra_id, (perProduct.get(v.extra_id) ?? 0) + 1);
  }

  return rows
    .map((v): FbSealedVariant => {
      const p = byId.get(v.extra_id)!;
      const label = v.label.trim();
      return {
        id: v.id,
        extraId: p.id,
        name:
          label && (perProduct.get(p.id) ?? 0) > 1
            ? `${p.name} · ${label}`
            : p.name,
        brand:
          (p.product_id ? brands.get(p.product_id) : null) ??
          scentBrand(p.attrs),
        sizeMl: bottleMl(p.attrs),
        price: v.price,
        imageUrl: p.images?.[0] ?? v.image_url ?? null,
        available: Math.max(v.on_hand_qty - v.reserved_qty, 0),
        status: p.status,
        selectable: p.status !== "archived" && v.is_active && !v.removed_at,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "mn"));
}

export async function getFullBottleAdmin(): Promise<FbAdminData> {
  const db = createAdminClient();
  if (!db) return EMPTY;

  const [
    participants,
    offerings,
    active,
    history,
    sales,
    ledger,
    prices,
    variants,
    totals,
  ] = await Promise.all([
    db
      .from("fb_participants")
      .select("*")

      .order("name"),
    db
      .from("fb_offerings")
      .select("*")
      .order("sort")
      .order("name")
      .order("size_ml"),
    db
      .from("fb_positions")
      .select("*")
      .in("status", ["waiting", "ordered"])
      .order("seq"),
    db
      .from("fb_positions")
      .select("*")
      .in("status", ["sold", "cancelled"])
      .order("seq", { ascending: false })
      .limit(HISTORY_LIMIT),
    db
      .from("fb_sales")
      .select(
        "id, offering_id, position_id, sold_price, principal, profit, reinvested_position_id, source, note, sold_at, fb_positions!fb_sales_position_id_fkey(participant_id), order_items(orders(order_no))",
      )
      .order("sold_at", { ascending: false })
      .limit(HISTORY_LIMIT),
    db
      .from("fb_ledger")
      .select("*")
      .order("id", { ascending: false })
      .limit(HISTORY_LIMIT),
    db
      .from("fb_offering_price_history")
      .select("offering_id, price, profit_bp, changed_at")
      .order("changed_at", { ascending: false })
      .limit(HISTORY_LIMIT),
    getSealedVariants(db),
    db.rpc("fb_participant_totals"),
  ]);

  // 42P01 = 0243 ажиллаагүй (dev/preview дээр migration хоцорсон) — хоосон.
  if (participants.error) return EMPTY;
  const variantById = new Map(variants.map((v) => [v.id, v]));

  return {
    participants: ((participants.data ?? []) as ParticipantRow[]).map(
      toParticipant,
    ),
    offerings: ((offerings.data ?? []) as OfferingRow[]).map((r) =>
      toOffering(r, variantById),
    ),
    positions: [
      ...((active.data ?? []) as PositionRow[]),
      ...((history.data ?? []) as PositionRow[]),
    ].map(toPosition),
    sales: ((sales.data ?? []) as unknown as SaleRow[]).map(toSale),
    ledger: ((ledger.data ?? []) as LedgerRow[]).map(toLedger),
    priceHistory: (
      (prices.data ?? []) as {
        offering_id: string;
        price: number;
        profit_bp: number;
        changed_at: string;
      }[]
    ).map(
      (r): FbPriceChange => ({
        offeringId: r.offering_id,
        price: r.price,
        profitBp: r.profit_bp,
        changedAt: r.changed_at,
      }),
    ),
    variants: variants.filter((v) => v.selectable),
    totals: Object.fromEntries(
      (
        (totals.data ?? []) as {
          participant_id: string;
          deposited: number;
          withdrawn: number;
          profit: number;
        }[]
      ).map((t) => [
        t.participant_id,
        {
          deposited: Number(t.deposited),
          withdrawn: Number(t.withdrawn),
          profit: Number(t.profit),
        },
      ]),
    ),
  };
}
