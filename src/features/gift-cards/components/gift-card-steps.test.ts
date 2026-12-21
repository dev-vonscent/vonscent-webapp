import { describe, expect, it } from "vitest";
import { GIFT_FAQ, recipientSteps } from "./gift-card-steps";

describe("recipientSteps", () => {
  it("guest: sign in → add points → use at checkout", () => {
    const steps = recipientSteps("guest", 100000);
    expect(steps.map((s) => s.title)).toEqual([
      "Нэвтрэх эсвэл бүртгүүлэх",
      "V point-оо дансандаа нэмэх",
      "Төлбөртөө ашиглах",
    ]);
    expect(steps[1]!.body).toContain("«100,000 V point-оо дансандаа нэмэх»");
  });

  it("signed-in: no registration step, points only after the button", () => {
    const steps = recipientSteps("signed-in", 200000);
    expect(steps.map((s) => s.title)).toEqual([
      "V point-оо дансандаа нэмэх",
      "Төлбөртөө ашиглах",
    ]);
    expect(steps.some((s) => /бүртгүүл/u.test(s.title + s.body))).toBe(false);
    expect(steps[0]!.body).toContain("Товч дарсны дараа");
  });
});

describe("GIFT_FAQ", () => {
  it("uses the approved questions", () => {
    expect(GIFT_FAQ.map((f) => f.q)).toEqual([
      "V point гэж юу вэ?",
      "Оноогоо нэг дор бүгдийг нь ашиглах ёстой юу?",
      "Хүргэлтийн төлбөрийг оноогоор төлж болох уу?",
      "Бэлгийн картаа хэзээнээс өмнө оноо болгох ёстой вэ?",
    ]);
  });
});
