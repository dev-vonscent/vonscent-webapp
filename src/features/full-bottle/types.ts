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
  isHouse: boolean;
  autoReinvest: boolean;
  balance: number;
  isActive: boolean;
  createdAt: string;
}

/** Сайтын бүтэн үнэртний хувилбар (нэмэлт бараа, `bottled` + `local_quantity`). */
export interface FbSealedVariant {
  id: string;
  /** «Creed Aventus · 100ml» */
  label: string;
  price: number;
  onHand: number;
  reserved: number;
  published: boolean;
}

export interface FbOffering {
  id: string;
  name: string;
  sizeMl: number;
  price: number;
  profitBp: number;
  leadDaysMin: number | null;
  leadDaysMax: number | null;
  proposedBy: string | null;
  extraVariantId: string | null;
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
  variants: FbSealedVariant[];
  totals: Record<string, FbParticipantTotals>;
}
