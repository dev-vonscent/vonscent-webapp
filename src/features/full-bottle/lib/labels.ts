import type { FbLedgerKind, FbPositionStatus } from "../types";

export const POSITION_STATUS_LABEL: Record<FbPositionStatus, string> = {
  waiting: "Хүлээгдэж буй",
  ordered: "Захиалсан",
  sold: "Ашгаа авсан",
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

/**
 * «Creed Aventus 100ml» — нэг мөрт жагсаалтад. Нэмэлт барааны нэрэнд хэмжээ
 * аль хэдийн орсон бол («… 100ml (лацтай)») давтахгүй.
 */
export function offeringLabel(o: {
  name: string;
  sizeMl: number | null;
}): string {
  if (!o.sizeMl) return o.name;
  const ml = `${o.sizeMl}ml`;
  return o.name.replace(/\s+/gu, "").toLowerCase().includes(ml)
    ? o.name
    : `${o.name} ${ml}`;
}
