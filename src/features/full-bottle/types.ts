/** Бүтэн үнэртний сан (0243) — админы хуудасны өгөгдөл. */

export type FbPositionStatus = "waiting" | "ordered" | "sold" | "cancelled";

export type FbLedgerKind =
  | "deposit"
  | "join"
  | "principal_return"
  | "profit"
  | "reinvest"
  | "cancel_refund"
  | "withdrawal"
  | "adjustment";

export interface FbParticipant {
  id: string;
  name: string;
  phone: string | null;
  note: string | null;
  balance: number;
  isActive: boolean;
  createdAt: string;
}

/** Сайтын бүтэн үнэртний хувилбар (нэмэлт бараа, `bottled` + `local_quantity`). */
export interface FbSealedVariant {
  id: string;
  /** `extra_products.id` — «Нэмэлт бараа» дээрх засах хуудас. */
  extraId: string;
  /** Барааны нэр (олон хувилбартай бол «· шошго»). */
  name: string;
  brand: string | null;
  sizeMl: number | null;
  price: number;
  imageUrl: string | null;
  /** Сайт дээр зарагдах боломжтой ширхэг (нөөц − түгжигдсэн). */
  available: number;
  status: "draft" | "published" | "archived";
  /** Шинэ бараа үүсгэхэд сонгож болох (архивлаагүй, идэвхтэй, хасаагүй). */
  selectable: boolean;
}

/**
 * Сангийн бараа. Нэр, хэмжээ, үнэ, зураг нь сайтын хувилбараас (0244) —
 * холбоос тасарсан бол сүүлд хадгалсан утга.
 */
export interface FbOffering {
  id: string;
  name: string;
  brand: string | null;
  sizeMl: number | null;
  /** Одоогийн үнэ — шинэ оролцоо энэ дүнгээр орно. 0 = үнэгүй (орох боломжгүй). */
  price: number;
  imageUrl: string | null;
  profitBp: number;
  leadDaysMin: number | null;
  leadDaysMax: number | null;
  extraVariantId: string | null;
  /** Холбоотой сайтын хувилбар; холбоогүй / тасарсан бол null. */
  variant: FbSealedVariant | null;
  linkedAt: string | null;
  isActive: boolean;
  sort: number;
}

export interface FbPosition {
  id: string;
  seq: number;
  offeringId: string;
  participantId: string;
  principal: number;
  profitBp: number;
  status: FbPositionStatus;
  reinvested: boolean;
  createdAt: string;
  orderedAt: string | null;
  soldAt: string | null;
}

export interface FbSale {
  id: string;
  offeringId: string;
  positionId: string | null;
  participantId: string | null;
  soldPrice: number;
  principal: number;
  profit: number;
  reinvested: boolean;
  source: "order" | "manual";
  orderNo: string | null;
  note: string | null;
  soldAt: string;
}

export interface FbLedgerEntry {
  id: number;
  participantId: string;
  kind: FbLedgerKind;
  amount: number;
  balanceAfter: number;
  positionId: string | null;
  note: string | null;
  createdAt: string;
}

export interface FbPriceChange {
  offeringId: string;
  price: number;
  profitBp: number;
  changedAt: string;
}

/** Оролцогчийн бүх гүйлгээний нийлбэр (`fb_participant_totals`). */
export interface FbParticipantTotals {
  deposited: number;
  withdrawn: number;
  profit: number;
}

export interface FbAdminData {
  participants: FbParticipant[];
  offerings: FbOffering[];
  /** Идэвхтэй (waiting/ordered) бүгд + сүүлийн дууссан/цуцлагдсан. */
  positions: FbPosition[];
  sales: FbSale[];
  ledger: FbLedgerEntry[];
  priceHistory: FbPriceChange[];
  /** Шинэ бараанд сонгож болох сайтын бүтэн үнэртнүүд. */
  variants: FbSealedVariant[];
  totals: Record<string, FbParticipantTotals>;
}
