import { describe, expect, it } from "vitest";
import { renderEmail } from "@/lib/email/layout";
import {
  buyerExpiryEmail,
  buyerRedeemedEmail,
  recipientEmail,
  reminderEmail,
} from "./email-docs";

const card = {
  token: "a".repeat(32),
  amount: 100000,
  from_name: "Болд",
  recipient_name: "Сараа",
  message: "Төрсөн өдрийн мэнд!",
  code: "VON-7K4P-Q9XM",
  expires_at: "2027-11-10T00:00:00Z",
};

describe("recipientEmail", () => {
  it("холбоос, код, QR, мэндчилгээ, хугацаа бүгд орно", () => {
    const { subject, doc } = recipientEmail(card, "https://vonscent.mn/");
    const { html, text } = renderEmail(doc);
    expect(subject).toBe("Болд танд Vonscent-ийн бэлгийн карт илгээлээ");
    expect(html).toContain(`https://vonscent.mn/gift/${card.token}`);
    expect(html).toContain(
      `https://vonscent.mn/api/gift-cards/${card.token}/qr`,
    );
    // Нүүр ба мэндчилгээний ар тал — хоёр зураг, хоёулаа картын холбоостой.
    expect(html).toContain(
      `https://vonscent.mn/api/gift-cards/${card.token}/image"`,
    );
    expect(html).toContain(
      `https://vonscent.mn/api/gift-cards/${card.token}/image?side=back`,
    );
    expect(doc.hero?.secondary?.alt).toBe(
      "Болд-ийн мэндчилгээ: Төрсөн өдрийн мэнд!",
    );
    expect(html).toContain("VON-7K4P-Q9XM");
    expect(text).toContain("«Төрсөн өдрийн мэнд!» — Болд");
    expect(text).toMatch(/хүртэл оноо болгох боломжтой/u);
  });

  it("мэндчилгээгүй бол note хоосон", () => {
    const { doc } = recipientEmail(
      { ...card, message: null },
      "https://vonscent.mn",
    );
    expect(doc.note).toBeUndefined();
  });

  it("тайлбар: илгээгчийн нэр, дүн өгөгдлөөс, ₮ давхардахгүй", () => {
    const { doc } = recipientEmail(
      { ...card, from_name: "Bas javkha", amount: 250000 },
      "https://vonscent.mn",
    );
    expect(doc.heading).toBe("Сараа, танд бэлэг ирлээ");
    expect(doc.paragraphs).toEqual([
      "Bas javkha танд Vonscent-ийн 250,000₮-ийн бэлгийн карт илгээлээ. " +
        "Картаа V point болгож дансандаа нэмээд хүссэн үнэртнээ өөрөө сонгоорой.",
    ]);
    expect(renderEmail(doc).text).not.toContain("₮₮");
  });
});

describe("reminderEmail", () => {
  it("ашиглаагүй сануулга нэр, код, холбоостой", () => {
    const { subject, doc } = reminderEmail(
      card,
      "unused",
      "https://vonscent.mn",
    );
    expect(subject).toBe("Сараа, таны бэлэг хүлээж байна");
    expect(renderEmail(doc).html).toContain("VON-7K4P-Q9XM");
  });

  it("хугацааны сануулга 7 / 30 хоногийг гарчигт", () => {
    expect(
      reminderEmail(card, "expiry_7", "https://vonscent.mn").subject,
    ).toMatch(/7 хоног/u);
    expect(
      reminderEmail(card, "expiry_30", "https://vonscent.mn").subject,
    ).toMatch(/30 хоног/u);
  });
});

describe("buyerRedeemedEmail", () => {
  it("хүлээн авагчийн нэр, кодгүй", () => {
    const { subject, doc } = buyerRedeemedEmail(card, "https://vonscent.mn");
    expect(subject).toBe("Сараа бэлгийн картаа хүлээн авлаа");
    expect(renderEmail(doc).html).not.toContain("VON-7K4P-Q9XM");
  });

  it("гарчиг: картаа ашигласныг хэлнэ; товч, тайлбар хэвээр", () => {
    const { doc } = buyerRedeemedEmail(card, "https://vonscent.mn");
    expect(doc.heading).toBe("Хүлээн авагч бэлгийн картаа ашиглалаа");
    expect(doc.paragraphs[0]).toContain(
      "Сараа таны илгээсэн 100,000₮-ийн бэлгийн картыг ашиглаж",
    );
    expect(doc.cta).toEqual({
      label: "Миний бэлгийн карт",
      href: "https://vonscent.mn/account/gift-cards",
    });
  });
});

describe("buyerExpiryEmail", () => {
  it("код, холбоос, хоногтой", () => {
    const { subject, doc } = buyerExpiryEmail(
      card,
      "expiry_7",
      "https://vonscent.mn",
    );
    expect(subject).toMatch(/Сараа.*7 хоног/u);
    const { html } = renderEmail(doc);
    expect(html).toContain("VON-7K4P-Q9XM");
    expect(html).toContain(`https://vonscent.mn/gift/${card.token}`);
  });
});

describe("хариу бичихийг санал болгох мөр байхгүй", () => {
  const SITE = "https://vonscent.mn";
  const UNSUB = `${SITE}/api/newsletter/unsubscribe?token=x`;
  const docs = {
    recipient: recipientEmail(card, SITE).doc,
    unused: reminderEmail(card, "unused", SITE).doc,
    expiry_7: reminderEmail(card, "expiry_7", SITE).doc,
    redeemed: buyerRedeemedEmail(card, SITE).doc,
    buyerExpiry: buyerExpiryEmail(card, "expiry_7", SITE).doc,
  };
  for (const [name, doc] of Object.entries(docs)) {
    it(`${name}: «хариу бич» байхгүй, unsubscribe хэвээр`, () => {
      const { html, text } = renderEmail({ ...doc, unsubscribeUrl: UNSUB });
      expect(html).not.toMatch(/хариу бич|туслая/u);
      expect(text).not.toMatch(/хариу бич|туслая/u);
      expect(html).toContain("Мэдэгдэл авахаа болих");
      expect(text).toContain(`Мэдэгдэл авахаа болих: ${UNSUB}`);
    });
  }

  it("ашигласны мэдэгдэл unsubscribe-гүй бол footer блок огт үлдэхгүй", () => {
    const { html, text } = renderEmail(docs.redeemed);
    expect(html).not.toContain("height:1px;background");
    expect(text.endsWith("—")).toBe(false);
    expect(text).not.toMatch(/\n—(\n|$)/u);
  });
});
