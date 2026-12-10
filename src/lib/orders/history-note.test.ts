import { describe, expect, it } from "vitest";
import { customerHistoryNote } from "./history-note";

describe("customerHistoryNote", () => {
  it("хүргэлтэд гарсныг cron-ийн цаггүйгээр", () => {
    expect(
      customerHistoryNote("shipping", "Автоматаар хүргэлтэд гарлаа (11:00)"),
    ).toBe("Хүргэлтэд гарсан");
    expect(customerHistoryNote("shipping", null)).toBe("Хүргэлтэд гарсан");
  });

  it("төлбөрийн сувгийг нууна", () => {
    expect(customerHistoryNote("confirmed", "Төлбөр төлөгдсөн (mock)")).toBe(
      "Төлбөр төлөгдсөн",
    );
  });

  it("дотоод тэмдэглэлийг нууна", () => {
    expect(
      customerHistoryNote("delivered", "Автоматаар хүргэгдсэн (23:00)"),
    ).toBeNull();
    expect(customerHistoryNote("confirmed", "Хаяг засварласан")).toBeNull();
    expect(
      customerHistoryNote(
        "confirmed",
        "Хүргэх өдөр 12/01 → 12/02 болж шилжлээ",
      ),
    ).toBeNull();
  });

  it("үүсгэсэн, цуцалсныг үлдээнэ", () => {
    expect(customerHistoryNote("pending", "Захиалга үүсгэгдсэн")).toBe(
      "Захиалга үүсгэгдсэн",
    );
    expect(customerHistoryNote("cancelled", "Хэрэглэгч цуцалсан")).toBe(
      "Та цуцалсан",
    );
  });
});
