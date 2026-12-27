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
const HISTORY_LIMIT = 500;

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
  is_house: boolean;
  auto_reinvest: boolean;
  balance: number;
  is_active: boolean;
  created_at: string;
}

interface OfferingRow {
  id: string;
  name: string;
  size_ml: number;
  price: number;
  profit_bp: number;
  lead_days_min: number | null;
  lead_days_max: number | null;
  proposed_by: string | null;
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
  isHouse: r.is_house,
  autoReinvest: r.auto_reinvest,
  balance: r.balance,
  isActive: r.is_active,
  createdAt: r.created_at,
});

const toOffering = (r: OfferingRow): FbOffering => ({
  id: r.id,
  name: r.name,
  sizeMl: r.size_ml,
  price: r.price,
  profitBp: r.profit_bp,
  leadDaysMin: r.lead_days_min,
  leadDaysMax: r.lead_days_max,
  proposedBy: r.proposed_by,
  extraVariantId: r.extra_variant_id,
  linkedAt: r.linked_at,
  isActive: r.is_active,
  sort: r.sort,
});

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

/**
 * Сайтын бүтэн үнэртний хувилбарууд — холбох сонголтод. 0238-ийн
 * тодорхойлолт: ангилал `bottled` + горим `local_quantity`.
 */
async function getSealedVariants(db: Db): Promise<FbSealedVariant[]> {
  const { data: cat } = await db
    .from("extra_categories")
    .select("id")
    .eq("slug", "bottled")
    .maybeSingle();
  if (!cat) return [];
  const { data: products } = await db
    .from("extra_products")
    .select("id, name, status")
    .eq("category_id", (cat as { id: string }).id)
    .eq("inventory_mode", "local_quantity")
    .neq("status", "archived");
  const byId = new Map(
    ((products ?? []) as { id: string; name: string; status: string }[]).map(
      (p) => [p.id, p],
    ),
  );
  if (byId.size === 0) return [];
  const { data: variants } = await db
    .from("extra_variants")
    .select("id, extra_id, label, price, on_hand_qty, reserved_qty, is_active")
    .in("extra_id", [...byId.keys()])
    .eq("is_active", true)
    .order("sort");
  return (
    (variants ?? []) as {
      id: string;
      extra_id: string;
      label: string;
      price: number;
      on_hand_qty: number;
      reserved_qty: number;
    }[]
  )
    .map((v) => {
      const p = byId.get(v.extra_id)!;
      return {
        id: v.id,
        label: v.label ? `${p.name} · ${v.label}` : p.name,
        price: v.price,
        onHand: v.on_hand_qty,
        reserved: v.reserved_qty,
        published: p.status === "published",
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, "mn"));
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
    db.from("fb_participants").select("*").order("is_house", { ascending: false }).order("name"),
    db.from("fb_offerings").select("*").order("sort").order("name").order("size_ml"),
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

  return {
    participants: ((participants.data ?? []) as ParticipantRow[]).map(toParticipant),
    offerings: ((offerings.data ?? []) as OfferingRow[]).map(toOffering),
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
    variants,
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
