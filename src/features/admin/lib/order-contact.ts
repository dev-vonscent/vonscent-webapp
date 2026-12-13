import { splitGiftWrapNote } from "./order-label";

type OrderContactSource = {
  ship_city: string | null;
  ship_district: string | null;
  ship_detail: string | null;
  note: string | null;
};

/**
 * Захиалгын дэлгэрэнгүй дэх «Хаяг» — хүргэгчид дамжуулахаар нэг удаа хуулна:
 * хаяг, шинэ мөрөнд тэмдэглэл. Бүсийн код (A, R …) болон бэлгийн боолтын chip
 * нь дотоод мэдээлэл тул хуулагдах текстэд орохгүй (клиент, 2026-12).
 */
export function orderAddressCopy(o: OrderContactSource): {
  address: string;
  note: string | null;
  giftWrap: boolean;
  text: string;
} {
  const address = [o.ship_city, o.ship_district, o.ship_detail]
    .map((s) => s?.trim())
    .filter(Boolean)
    .join(", ");
  const { giftWrap, note } = splitGiftWrapNote(o.note);
  return {
    address,
    note,
    giftWrap,
    text: note ? `${address}\n${note}` : address,
  };
}
