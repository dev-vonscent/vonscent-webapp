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
  overlayColors: null,
});
// Хувийн утгууд — нүүрэнд ХЭЗЭЭ Ч гарах ёсгүй.
const text: GiftCardFaceText = {
  amount: 1000000,
  recipientName: "СарааХүлээнАвагч",
  message: "ХувийнМэндчилгээ",
  fromName: "БолдИлгээгч",
};
const personal = [text.recipientName, text.message, text.fromName];
const IDS = [
  "classic",
  "birthday",
  "love",
  "thank-you",
  "march-8",
  "new-year",
  "tsagaan-sar",
  "teacher",
];

describe("GiftCardFront", () => {
  it.each(IDS)(
    "%s: зөвхөн дүн + vonscent.mn — шошго, гарчиг, тайлбар, хувийн текст гарахгүй",
    (id) => {
      // Route нь `card`-ыг бүтнээр нь дамжуулдаг ч нүүр зөвхөн дүнг уншина.
      for (const background of [null, <div key="bg" data-bg="" />]) {
        const d = design(id);
        const html = renderToStaticMarkup(
          <GiftCardFront
            design={d}
            text={text}
            u={u}
            logo={null}
            background={background}
          />,
        );
        for (const p of personal) expect(html).not.toContain(p);
        expect(html).toContain("1,000,000₮");
        expect(html).toContain("vonscent.mn");
        expect(html).not.toContain("БЭЛГИЙН КАРТ");
        expect(html).not.toContain(d.heading);
        expect(html).not.toContain(d.defaultMessage ?? "");
        expect(html).not.toContain("V point");
        expect(html).not.toContain("Өөрт тохирох үнэрээ");
        // Текстийн бүх хэсэг (лого slot null) — дүн ба вэб хаяг л.
        const textOnly = html
          .replace(/<[^>]+>/gu, " ")
          .replace(/\s+/gu, " ")
          .trim();
        expect(textOnly).toBe("1,000,000₮ vonscent.mn");
      }
    },
  );

  it("лого, дүн, vonscent.mn тус бүр өөрийн өнгөтэй", () => {
    const d = {
      ...design("classic"),
      imageUrl: "x",
      overlayColors: {
        front: { logo: "#111111", amount: "#222222", footer: "#333333" },
      },
    };
    const html = renderToStaticMarkup(
      <GiftCardFront
        design={d}
        text={text}
        u={u}
        logo={<i data-logo="" />}
        background={<div />}
      />,
    );
    expect(html).toMatch(/color:#111111[^>]*><i data-logo/u);
    expect(html).toMatch(/color:#222222[^>]*>1,000,000₮/u);
    expect(html).toMatch(/color:#333333[^>]*>vonscent\.mn/u);
  });

  it("дэвсгэр зурагтай бол код-чимэглэл, хүрээ зурахгүй", () => {
    const withImage = renderToStaticMarkup(
      <GiftCardFront
        design={design("classic")}
        text={text}
        u={u}
        logo={null}
        background={<div data-bg="" />}
      />,
    );
    expect(withImage).not.toContain("<svg");
    expect(withImage).not.toContain("inset 0 0 0");
    const without = renderToStaticMarkup(
      <GiftCardFront
        design={design("classic")}
        text={text}
        u={u}
        logo={null}
      />,
    );
    expect(without).toContain("<svg");
  });
});

describe("GiftCardMessageBack", () => {
  it("хувийн мэндчилгээ ар талд гарна", () => {
    const html = renderToStaticMarkup(
      <GiftCardMessageBack
        design={design("birthday")}
        text={text}
        u={u}
        logo={null}
      />,
    );
    for (const p of personal) expect(html).toContain(p);
  });

  it("Хэнд → Хэнээс → шугам → мэндчилгээ; илгээгч нэг л удаа", () => {
    const d = {
      ...design("birthday"),
      overlayColors: { back: { divider: "#ABCDEF" } },
    };
    const html = renderToStaticMarkup(
      <GiftCardMessageBack design={d} text={text} u={u} logo={null} />,
    );
    const to = html.indexOf("Хэнд:");
    const recipient = html.indexOf(text.recipientName);
    const from = html.indexOf("Хэнээс:");
    const sender = html.indexOf(text.fromName);
    const line = html.indexOf("background-color:#ABCDEF");
    const message = html.indexOf(text.message);
    expect(to).toBeGreaterThan(-1);
    expect(to).toBeLessThan(recipient);
    expect(recipient).toBeLessThan(from);
    expect(from).toBeLessThan(sender);
    expect(sender).toBeLessThan(line);
    expect(line).toBeLessThan(message);
    expect(html.split(text.fromName)).toHaveLength(2);
    expect(html).not.toContain("БЭЛГИЙН КАРТ");
    expect(html).not.toContain("— ");
  });

  it("мөр шилжилт хадгална (pre-line), жишээ текст hardcode биш", () => {
    const html = renderToStaticMarkup(
      <GiftCardMessageBack
        design={{ ...design("love"), defaultMessage: null }}
        text={{ ...text, message: "Мөр нэг\r\nМөр хоёр" }}
        u={u}
        logo={null}
      />,
    );
    expect(html).toContain("Мөр нэг\nМөр хоёр");
    expect(html).toContain("white-space:pre-line");
    for (const sample of ["Номин", "Тэмүүлэн", "♥", "❤"])
      expect(html).not.toContain(sample);
  });

  it("Хэнд/Хэнээс мөрийн өнгө label ба нэрэнд; нүүрний өнгө ар талд нөлөөлөхгүй", () => {
    const d = {
      ...design("birthday"),
      overlayColors: {
        back: { to: "#101010", from: "#202020", message: "#303030" },
      },
    };
    const html = renderToStaticMarkup(
      <GiftCardMessageBack design={d} text={text} u={u} logo={null} />,
    );
    expect(html).toMatch(
      /color:#101010[^>]*><div[^>]*>Хэнд:<\/div><div[^>]*>СарааХүлээнАвагч/u,
    );
    expect(html).toMatch(
      /color:#202020[^>]*><div[^>]*>Хэнээс:<\/div><div[^>]*>БолдИлгээгч/u,
    );
    expect(html).toMatch(/color:#303030[^>]*>ХувийнМэндчилгээ/u);
    const withFront = renderToStaticMarkup(
      <GiftCardMessageBack
        design={{
          ...d,
          overlayColors: {
            ...d.overlayColors,
            front: { logo: "#FF0000", amount: "#00FF00" },
          },
        }}
        text={text}
        u={u}
        logo={null}
      />,
    );
    expect(withFront).toBe(html);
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
      <GiftCardMessageBack
        design={design("birthday")}
        text={text}
        u={u}
        logo={null}
      />,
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
        <GiftCardMessageBack
          design={design("love")}
          text={card}
          u={u}
          logo={null}
          background={<div />}
        />,
      ),
      renderToStaticMarkup(
        <GiftCardFront
          design={design("love")}
          text={card}
          u={u}
          logo={null}
          background={<div />}
        />,
      ),
    ]) {
      expect(html).not.toContain(card.code);
      expect(html).not.toContain(card.token);
      expect(html.toLowerCase()).not.toContain("qr");
    }
  });
});
