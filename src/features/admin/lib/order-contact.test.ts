import { describe, expect, it } from "vitest";
import { orderAddressCopy } from "./order-contact";

const base = {
  ship_city: "Улаанбаатар",
  ship_district: "Баянгол",
  ship_detail: "1-р хороо, 5-р байр",
  note: null,
};

describe("orderAddressCopy", () => {
  it("хаягийг бүсийн кодгүйгээр, тэмдэглэлгүй бол ганц мөрөөр", () => {
    expect(orderAddressCopy(base).text).toBe(
      "Улаанбаатар, Баянгол, 1-р хороо, 5-р байр",
    );
  });

  it("тэмдэглэлийг шинэ мөрөнд нэмнэ", () => {
    expect(orderAddressCopy({ ...base, note: "Орцны код 1234" }).text).toBe(
      "Улаанбаатар, Баянгол, 1-р хороо, 5-р байр\nОрцны код 1234",
    );
  });

  it("бэлгийн боолтын chip-ийг хасна", () => {
    const r = orderAddressCopy({
      ...base,
      note: "Бэлгийн боолт хийлгэх · Орцны код 1234",
    });
    expect(r.giftWrap).toBe(true);
    expect(r.text).toBe(
      "Улаанбаатар, Баянгол, 1-р хороо, 5-р байр\nОрцны код 1234",
    );
  });

  it("зөвхөн бэлгийн боолт бол тэмдэглэлийн мөр үлдэхгүй", () => {
    const r = orderAddressCopy({ ...base, note: "Бэлгийн боолт хийлгэх" });
    expect(r.note).toBeNull();
    expect(r.text).toBe("Улаанбаатар, Баянгол, 1-р хороо, 5-р байр");
  });

  it("хоосон дүүрэг алгасна", () => {
    expect(
      orderAddressCopy({ ...base, ship_district: null, ship_detail: "Х" }).text,
    ).toBe("Улаанбаатар, Х");
  });
});
