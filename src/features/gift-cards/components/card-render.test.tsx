import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { GiftCardDesign, GiftCardFaceText } from "../types";
import { GiftCardFront, GiftCardMessageBack } from "./card-render";

const u = (px: number) => `${px}px`;
const design = (id: string): GiftCardDesign => ({
  id,
  title: "Төрсөн өдөр",
  heading: "Төрсөн өдрийн мэнд хүргэе!",
  defaultMessage: "Шинэ насандаа өөртөө тохирох үнэрээ олоорой.",
  imageUrl: null,
  backImageUrl: null,
  bgColor: "#C2245C",
  textColor: "#FFFFFF",
  mutedColor: "#FBE3EC",
  accentColor: "#0E0E0E",
});
// Хувийн утгууд — нүүрэнд ХЭЗЭЭ Ч гарах ёсгүй.
const text: GiftCardFaceText = {
  amount: 1000000,
  recipientName: "СарааХүлээнАвагч",
  message: "ХувийнМэндчилгээ",
  fromName: "БолдИлгээгч",
};
const personal = [text.recipientName, text.message, text.fromName];
const IDS = ["classic", "birthday", "love", "thank-you", "march-8", "new-year", "tsagaan-sar", "teacher"];

describe("GiftCardFront", () => {
  it.each(IDS)("%s: нэр, мэндчилгээ, илгээгч гарахгүй; дүн, гарчиг гарна", (id) => {
    // Route нь `card`-ыг бүтнээр нь дамжуулдаг ч нүүр зөвхөн дүнг уншина.
    for (const background of [null, <div key="bg" data-bg="" />]) {
      const html = renderToStaticMarkup(
        <GiftCardFront design={design(id)} text={text} u={u} logo={null} background={background} />,
      );
      for (const p of personal) expect(html).not.toContain(p);
      expect(html).toContain("1,000,000₮");
      expect(html).toContain("Төрсөн өдрийн мэнд хүргэе!");
    }
  });

  it("дэвсгэр зурагтай бол код-чимэглэл, хүрээ зурахгүй", () => {
    const withImage = renderToStaticMarkup(
      <GiftCardFront design={design("classic")} text={text} u={u} logo={null} background={<div data-bg="" />} />,
    );
    expect(withImage).not.toContain("<svg");
    expect(withImage).not.toContain("inset 0 0 0");
    const without = renderToStaticMarkup(
      <GiftCardFront design={design("classic")} text={text} u={u} logo={null} />,
    );
    expect(without).toContain("<svg");
  });
});

describe("GiftCardMessageBack", () => {
  it("хувийн мэндчилгээ ар талд гарна", () => {
    const html = renderToStaticMarkup(
      <GiftCardMessageBack design={design("birthday")} text={text} u={u} logo={null} />,
    );
    for (const p of personal) expect(html).toContain(p);
  });

  it("ар талын дэвсгэр зурагтай бол хүрээ зурахгүй, зураггүй бол хүрээтэй", () => {
    const withImage = renderToStaticMarkup(
      <GiftCardMessageBack
        design={design("birthday")}
        text={text}
        u={u}
        logo={null}
        background={<div data-bg="back" />}
      />,
    );
    expect(withImage).toContain('data-bg="back"');
    expect(withImage).not.toContain("inset 0 0 0");
    for (const p of personal) expect(withImage).toContain(p);
    const without = renderToStaticMarkup(
      <GiftCardMessageBack design={design("birthday")} text={text} u={u} logo={null} />,
    );
    expect(without).toContain("inset 0 0 0");
  });

  it("код, token, QR аль ч талд гарахгүй (route `card`-ыг бүтнээр дамжуулдаг)", () => {
    const card = {
      ...text,
      code: "VSGC-SECRET-CODE",
      token: "0123456789abcdef0123456789abcdef",
    };
    for (const html of [
      renderToStaticMarkup(
        <GiftCardMessageBack design={design("love")} text={card} u={u} logo={null} background={<div />} />,
      ),
      renderToStaticMarkup(
        <GiftCardFront design={design("love")} text={card} u={u} logo={null} background={<div />} />,
      ),
    ]) {
      expect(html).not.toContain(card.code);
      expect(html).not.toContain(card.token);
      expect(html.toLowerCase()).not.toContain("qr");
    }
  });
});
