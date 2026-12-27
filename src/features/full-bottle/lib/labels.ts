import type { FbLedgerKind, FbPositionStatus } from "../types";

export const POSITION_STATUS_LABEL: Record<FbPositionStatus, string> = {
  waiting: "Хүлээгдэж буй",
  ordered: "Захиалсан",
  sold: "Зарагдсан",
  cancelled: "Цуцалсан",
};

export const LEDGER_KIND_LABEL: Record<FbLedgerKind, string> = {
  deposit: "Цэнэглэлт",
  join: "Бараанд орсон",
  principal_return: "Үндсэн мөнгө буцсан",
  profit: "Ашиг",
  reinvest: "Дахин орсон",
  cancel_refund: "Цуцалж буцаасан",
  withdrawal: "Мөнгө татсан",
  adjustment: "Залруулга",
};

/** Гүйлгээний шүүлтүүрийн бүлэг — найман төрлийг дөрөв болгоно. */
export const LEDGER_GROUPS = [
  { value: "money", label: "Цэнэглэлт, татах", kinds: ["deposit", "withdrawal", "adjustment"] },
  { value: "profit", label: "Ашиг", kinds: ["profit"] },
  { value: "queue", label: "Дараалал", kinds: ["join", "principal_return", "reinvest", "cancel_refund"] },
] as const satisfies readonly {
  value: string;
  label: string;
  kinds: readonly FbLedgerKind[];
}[];

export type LedgerGroup = (typeof LEDGER_GROUPS)[number]["value"];
