import type { CSSProperties, ReactNode } from "react";
import type { GiftCardDesign, GiftCardFaceText } from "../types";
import {
  BACK_LAYOUT as B,
  BACK_PAPER,
  CARD_W,
  FRONT_LAYOUT as L,
  clampText,
  money,
  ornamentColor,
  resolveOverlayColors,
  type CardUnit,
} from "../layout";
import { GiftCardOrnament } from "./card-ornaments";

/**
 * Бэлгийн картын нүүр (`GiftCardFront`, загварын cover — лого, дүн,
 * vonscent.mn л) ба мэндчилгээний ар тал (`GiftCardMessageBack`, Хэнд /
 * Хэнээс / мэндчилгээ)-ын НЭГ renderer — DOM preview (`GiftCardFace`), админ
 * preview ба PNG (`/api/gift-cards/[token]/image`, satori → имэйл) бүгд
 * үүнийг зурна. Элемент бүрийн өнгө `resolveOverlayColors(design)`-оос.
 *
 * Satori-д тохирох байх ёстой тул: зөвхөн inline style (Tailwind класс,
 * `next/image`, browser API, hook-гүй), олон хүүхэдтэй div бүр
 * `display: flex`. Хэмжээ бүр `u(px)`-ээр — DOM `cqw`, PNG `px × scale`.
 *
 * Шугам/хүрээг `border`-оор БҮҮ зур (globals.css нь DOM-д бүх border-ийг
 * transparent болгодог) — `boxShadow: inset 0 0 0 …`.
 *
 * Style-д `undefined` утга бүү өг — satori `opacity: undefined`,
 * `fontFamily: undefined` дээр унадаг (property-г бүхэлд нь орхи).
 *
 * Орчноос хамаарах хоёр хэсэг slot-оор ирнэ:
 *   background — DOM `next/image`, PNG sharp-аар бэлдсэн JPEG data URL
 *                (нүүр `design.imageUrl`, ар `design.backImageUrl`)
 *   logo       — DOM `.brand-mark` (CSS mask, wrapper-ийн `color`-оос),
 *                PNG `overlay.<side>.logo` өнгөөр будсан PNG data URL
 *
 * Код ХЭЗЭЭ Ч энд гарахгүй: карт хуваалцагдана, код нь нууц (§5.3).
 */

/** Мөрийн clamp — браузер ба satori хоёулаа ижил дүрмээр «…» тавина. */
function clampLines(lines: number): CSSProperties {
  return {
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: lines,
    overflow: "hidden",
    textOverflow: "ellipsis",
  };
}

export function GiftCardFront({
  design,
  text,
  u,
  background = null,
  logo,
  fontFamily,
}: {
  design: GiftCardDesign;
  /**
   * Нүүрэнд зөвхөн дүн. Нэр, мэндчилгээ, илгээгч нь ар талд
   * (`GiftCardMessageBack`) — нүүр бол загварын cover.
   */
  text: Pick<GiftCardFaceText, "amount">;
  u: CardUnit;
  /** Дэвсгэр зураг (бүтэн дүүргэнэ). Байхгүй бол цул өнгө + чимэглэл. */
  background?: ReactNode;
  /** `FRONT_LAYOUT.logo.height` өндөртэй лого. */
  logo: ReactNode;
  /** PNG-д заавал (satori-д удамшил байхгүй); DOM сайтын фонтоос удамшина. */
  fontFamily?: string;
}) {
  // Загварын гарчиг/тайлбар (`heading`, `defaultMessage`) нүүрэнд зурагдахгүй —
  // зурагт шингэсэн бичигтэй давхардана. Систем: лого, дүн, vonscent.mn л.
  const c = resolveOverlayColors(design).front;

  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: "100%",
        height: "100%",
        display: "flex",
        overflow: "hidden",
        // Зурагтай бол цул өнгө хэрэггүй (зураг бүтэн дүүргэнэ) — DOM-д
        // ачааллын үеэр өнгөт хайрцаг биш skeleton харагдана.
        ...(!background && { backgroundColor: design.bgColor }),
        color: design.textColor,
        ...(fontFamily && { fontFamily }),
      }}
    >
      {/*
        Дэвсгэр зурагтай бол код-чимэглэл (тойрог, дүрс) ба хүрээ зурахгүй —
        зураг өөрөө хүрээ/гүнтэй байж болох тул давхардана.
      */}
      {background ?? <GiftCardOrnament design={design} u={u} />}

      <div
        style={{
          position: "absolute",
          left: u(L.padX),
          top: u(L.padTop),
          height: u(L.logo.height),
          color: c.logo,
          display: "flex",
        }}
      >
        {logo}
      </div>

      <div
        style={{
          position: "absolute",
          right: u(L.padX),
          top: u(L.padTop),
          fontSize: u(L.amount.fontSize),
          fontWeight: L.amount.weight,
          fontVariantNumeric: "tabular-nums",
          lineHeight: 1,
          color: c.amount,
          display: "flex",
        }}
      >
        {money(text.amount)}
      </div>

      <div
        style={{
          position: "absolute",
          left: u(L.padX),
          bottom: u(L.padBottom),
          fontSize: u(L.footer.fontSize),
          fontWeight: L.footer.weight,
          letterSpacing: u(L.footer.letterSpacing),
          color: c.footer,
          display: "flex",
        }}
      >
        vonscent.mn
      </div>
    </div>
  );
}

/**
 * Ар тал — захидал маягийн мэндчилгээ. Дэвсгэр нь `design.backImageUrl`
 * (бүх загварт ижил цаасан самбартай — `BACK_PAPER`; байхгүй бол цул өнгө +
 * давхар нимгэн хүрээ). Тасархайд том лого, цаасны баруун дээд дүн, цаасны
 * голд «Хэнд: Номин» / «Хэнээс: Тэмүүлэн» блок → нимгэн шугам → мэндчилгээ
 * (Caveat, зүүн тийш, бага зэрэг хазайсан, мөр шилжилт хадгална, 5 мөр
 * хүртэл), цаасны доор vonscent.mn. Илгээгч зөвхөн блокт —
 * баруун доод гарын үсэг байхгүй. Код, QR, token ХЭЗЭЭ Ч энд орохгүй — PNG нь
 * хуваалцагдана. Нэр хоосон (preview-д бичиж амжаагүй) бол label үлдэж нэр
 * хоосон. Мэндчилгээний хазайлт `rotate` + `transformOrigin: 0 0` — эргэлт
 * layout-ын дараа тул мөр таслалт DOM, satori хоёрт ижил.
 */
export function GiftCardMessageBack({
  design,
  text,
  u,
  background = null,
  logo,
  fontFamily,
  messageFontFamily,
}: {
  design: GiftCardDesign;
  text: GiftCardFaceText;
  u: CardUnit;
  /**
   * Ар талын дэвсгэр зураг (бүтэн дүүргэнэ). Байхгүй бол цул өнгө + хүрээ;
   * зурагтай үед хүрээ зурахгүй (зураг өөрөө хүрээ/чимэглэлтэй).
   */
  background?: ReactNode;
  /** `BACK_LAYOUT.logo.height` өндөртэй лого. */
  logo: ReactNode;
  fontFamily?: string;
  /**
   * Гар бичмэл хэсгийн (нэрс, мэндчилгээ) фонт (Caveat → Inter). DOM
   * `GIFT_MESSAGE_FONT_FAMILY`, PNG `GIFT_MESSAGE_OG_FONT_FAMILY`.
   */
  messageFontFamily?: string;
}) {
  const recipient = clampText(text.recipientName, B.names.name.maxChars);
  const from = clampText(text.fromName, B.names.name.maxChars);
  const message = clampText(
    (text.message.trim() || design.defaultMessage || "").replace(
      /\r\n?/gu,
      "\n",
    ),
    B.message.maxChars,
  );
  const c = resolveOverlayColors(design).back;
  // Хүрээ нь зураггүй үеийн fallback чимэглэл — overlay биш.
  const ink = ornamentColor(design);
  const hand: CSSProperties = messageFontFamily
    ? { fontFamily: messageFontFamily }
    : {};

  const frame = (f: typeof B.frame | typeof B.frameInner) => (
    <div
      style={{
        position: "absolute",
        left: u(f.inset),
        top: u(f.inset),
        right: u(f.inset),
        bottom: u(f.inset),
        borderRadius: u(f.radius),
        boxShadow: `inset 0 0 0 ${u(f.stroke)} ${ink}`,
        opacity: f.opacity,
        display: "flex",
      }}
    />
  );

  /** «Хэнд: Номин» — label + нэр нэг өнгөөр, нэр нь `labelWidth`-ээс эхэлнэ. */
  const row = (label: string, name: string, color: string, first: boolean) => (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        color,
        ...(!first && { marginTop: u(B.names.rowGap) }),
      }}
    >
      <div
        style={{
          width: u(B.names.labelWidth),
          flexShrink: 0,
          fontSize: u(B.names.label.fontSize),
          fontWeight: B.names.label.weight,
          letterSpacing: u(B.names.label.letterSpacing),
          opacity: B.names.label.opacity,
          display: "flex",
        }}
      >
        {label}
      </div>
      <div
        style={{
          flex: 1,
          minWidth: 0,
          fontSize: u(B.names.name.fontSize),
          lineHeight: B.names.name.lineHeight,
          // Хоосон нэртэй мөр ч ижил өндөртэй (preview бичиж эхлэхээс өмнө).
          minHeight: u(B.names.name.fontSize * B.names.name.lineHeight),
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          display: "flex",
          ...hand,
        }}
      >
        {name}
      </div>
    </div>
  );

  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: "100%",
        height: "100%",
        display: "flex",
        overflow: "hidden",
        // Зурагтай бол цул өнгө хэрэггүй (зураг бүтэн дүүргэнэ) — DOM-д
        // ачааллын үеэр өнгөт хайрцаг биш skeleton харагдана.
        ...(!background && { backgroundColor: design.bgColor }),
        color: design.textColor,
        ...(fontFamily && { fontFamily }),
      }}
    >
      {/* Fragment-гүй (satori) — зурагтай бол хүрээ зурахгүй. */}
      {background ?? frame(B.frame)}
      {background ? null : frame(B.frameInner)}

      <div
        style={{
          position: "absolute",
          left: u(B.logo.left),
          top: u(B.logo.top),
          height: u(B.logo.height),
          color: c.logo,
          display: "flex",
        }}
      >
        {logo}
      </div>

      <div
        style={{
          position: "absolute",
          right: u(CARD_W - BACK_PAPER.x - BACK_PAPER.w + B.amount.right),
          top: u(B.amount.top),
          fontSize: u(B.amount.fontSize),
          fontWeight: B.amount.weight,
          fontVariantNumeric: "tabular-nums",
          lineHeight: 1,
          color: c.amount,
          display: "flex",
        }}
      >
        {money(text.amount)}
      </div>

      <div
        style={{
          position: "absolute",
          left: u(B.letter.left),
          top: u(B.letter.top),
          bottom: u(B.letter.bottom),
          width: u(B.letter.width),
          display: "flex",
          flexDirection: "column",
          // Байрлал тогтмол: Хэнд/Хэнээс бичих явцад хөдлөхгүй, мэндчилгээ
          // доошоо л урсана (5 мөр хүртэл хайрцагт багтана — layout.test).
          justifyContent: "flex-start",
          alignItems: "stretch",
        }}
      >
        {row("Хэнд:", recipient, c.to, true)}
        {row("Хэнээс:", from, c.from, false)}
        <div
          style={{
            marginTop: u(B.divider.marginTop),
            height: u(B.divider.stroke),
            backgroundColor: c.divider,
            display: "flex",
          }}
        />
        {message ? (
          <div
            style={{
              ...clampLines(B.message.maxLines),
              marginTop: u(B.message.marginTop),
              fontSize: u(B.message.fontSize),
              lineHeight: B.message.lineHeight,
              fontWeight: B.message.weight,
              color: c.message,
              textAlign: "left",
              // Хэрэглэгчийн мөр шилжилт хадгалагдана (давхар зай нэг болно),
              // урт мөр өргөндөө нугарна — satori ч `pre-line`-ийг дэмждэг.
              whiteSpace: "pre-line",
              overflowWrap: "break-word",
              wordBreak: "break-word",
              // Гараар бичсэн мэт бага зэрэг өгсүүлнэ (layout-ын дараа эргэнэ).
              transform: `rotate(${B.message.rotate}deg)`,
              transformOrigin: "0 0",
              ...hand,
            }}
          >
            {message}
          </div>
        ) : null}
      </div>

      <div
        style={{
          position: "absolute",
          left: u(B.footer.left),
          bottom: u(B.footer.bottom),
          fontSize: u(B.footer.fontSize),
          fontWeight: B.footer.weight,
          letterSpacing: u(B.footer.letterSpacing),
          color: c.footer,
          display: "flex",
        }}
      >
        vonscent.mn
      </div>
    </div>
  );
}
