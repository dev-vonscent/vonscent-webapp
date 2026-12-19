import type { CSSProperties, ReactNode } from "react";
import type { GiftCardDesign, GiftCardFaceText } from "../types";
import {
  BACK_LAYOUT as B,
  FRONT_FALLBACK_SUBTEXT,
  FRONT_LAYOUT as L,
  clampText,
  money,
  ornamentColor,
  type CardUnit,
} from "../layout";
import { GiftCardOrnament } from "./card-ornaments";

/**
 * Бэлгийн картын нүүр (`GiftCardFront`, загварын cover — хувийн текстгүй) ба
 * мэндчилгээний ар тал (`GiftCardMessageBack`, нэр/мэндчилгээ/илгээгч)-ын НЭГ renderer — DOM preview (`GiftCardFace`) ба PNG
 * (`/api/gift-cards/[token]/image`, satori) хоёулаа үүнийг зурна.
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
 *   logo       — DOM `.brand-mark` (CSS mask), PNG будсан PNG data URL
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
  const heading = clampText(design.heading, L.heading.maxChars);
  const subtext = clampText(
    design.defaultMessage?.trim() || FRONT_FALLBACK_SUBTEXT,
    L.subtext.maxChars,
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
        backgroundColor: design.bgColor,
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
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          textAlign: "right",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <div
          style={{
            fontSize: u(L.amount.fontSize),
            fontWeight: L.amount.weight,
            lineHeight: 1,
          }}
        >
          {money(text.amount)}
        </div>
        <div
          style={{
            marginTop: u(L.points.marginTop),
            fontSize: u(L.points.fontSize),
            fontWeight: L.points.weight,
            color: design.mutedColor,
          }}
        >
          {`= ${text.amount.toLocaleString("en-US")} V point`}
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: u(L.padX),
          top: u(L.body.top),
          height: u(L.body.height),
          width: u(L.body.width),
          display: "flex",
          flexDirection: "column",
          // Safe area-д босоогоор голлоно — богино гарчиг дээш наалдахгүй.
          justifyContent: "center",
        }}
      >
        <div
          style={{
            marginBottom: u(L.eyebrow.marginBottom),
            fontSize: u(L.eyebrow.fontSize),
            fontWeight: L.eyebrow.weight,
            letterSpacing: u(L.eyebrow.letterSpacing),
            // Дэвсгэр зурагтай бол өргөлт зурагтай зөрж магадгүй — бүдэг текст.
            color: background ? design.mutedColor : ornamentColor(design),
            display: "flex",
          }}
        >
          БЭЛГИЙН КАРТ
        </div>
        <div
          style={{
            ...clampLines(L.heading.maxLines),
            fontSize: u(L.heading.fontSize),
            lineHeight: L.heading.lineHeight,
            fontWeight: L.heading.weight,
            letterSpacing: u(L.heading.letterSpacing),
          }}
        >
          {heading}
        </div>
        <div
          style={{
            ...clampLines(L.subtext.maxLines),
            marginTop: u(L.subtext.marginTop),
            maxWidth: u(L.subtext.maxWidth),
            fontSize: u(L.subtext.fontSize),
            lineHeight: L.subtext.lineHeight,
            color: design.mutedColor,
            overflowWrap: "break-word",
            wordBreak: "break-word",
          }}
        >
          {subtext}
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: u(L.padX),
          bottom: u(L.padBottom),
          fontSize: u(L.footer.fontSize),
          fontWeight: L.footer.weight,
          letterSpacing: u(L.footer.letterSpacing),
          color: design.mutedColor,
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
 * (байхгүй бол цул өнгө + давхар нимгэн хүрээ), «Сараа танд,» → мэндчилгээ
 * (4 мөр хүртэл) → «— Болд». Код, QR, token ХЭЗЭЭ Ч энд орохгүй — PNG нь
 * хуваалцагдана. Хоосон нэр (preview-д бичиж амжаагүй) бол тэр мөр
 * зурагдахгүй. Гар бичмэлийг хазайлгахгүй (rotate) — satori ба браузерын
 * transform-origin/мөр таслалт зөрдөг.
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
   * Гар бичмэл хэсгийн (мэндчилгээ, хаяглалт, гарын үсэг) фонт (Caveat →
   * Inter). DOM `GIFT_MESSAGE_FONT_FAMILY`, PNG `GIFT_MESSAGE_OG_FONT_FAMILY`.
   */
  messageFontFamily?: string;
}) {
  const recipient = clampText(text.recipientName, B.salutation.maxChars);
  const from = clampText(text.fromName, B.signature.maxChars);
  const message = clampText(
    text.message.trim() || design.defaultMessage || "",
    B.message.maxChars,
  );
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
        backgroundColor: design.bgColor,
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
          left: u(B.padX),
          top: u(B.padY),
          height: u(B.logo.height),
          display: "flex",
        }}
      >
        {logo}
      </div>

      <div
        style={{
          position: "absolute",
          right: u(B.padX),
          top: u(B.padY),
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
        }}
      >
        <div
          style={{
            fontSize: u(B.eyebrow.fontSize),
            fontWeight: B.eyebrow.weight,
            letterSpacing: u(B.eyebrow.letterSpacing),
            color: ink,
            display: "flex",
          }}
        >
          БЭЛГИЙН КАРТ
        </div>
        <div
          style={{
            marginTop: u(B.amount.marginTop),
            fontSize: u(B.amount.fontSize),
            fontWeight: B.amount.weight,
            fontVariantNumeric: "tabular-nums",
            lineHeight: 1,
            display: "flex",
          }}
        >
          {money(text.amount)}
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: u(B.padX),
          top: u(B.letter.top),
          bottom: u(B.letter.bottom),
          width: u(B.letter.width),
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          ...hand,
        }}
      >
        {recipient ? (
          <div
            style={{
              ...clampLines(B.salutation.maxLines),
              fontSize: u(B.salutation.fontSize),
              lineHeight: B.salutation.lineHeight,
            }}
          >
            {`${recipient} танд,`}
          </div>
        ) : null}
        {message ? (
          <div
            style={{
              ...clampLines(B.message.maxLines),
              ...(recipient && { marginTop: u(B.message.marginTop) }),
              fontSize: u(B.message.fontSize),
              lineHeight: B.message.lineHeight,
              fontWeight: B.message.weight,
              overflowWrap: "break-word",
              wordBreak: "break-word",
            }}
          >
            {message}
          </div>
        ) : null}
      </div>

      {from ? (
        <div
          style={{
            position: "absolute",
            right: u(B.padX),
            bottom: u(B.signature.bottom),
            maxWidth: u(B.signature.maxWidth),
            fontSize: u(B.signature.fontSize),
            lineHeight: B.signature.lineHeight,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            display: "flex",
            ...hand,
          }}
        >
          {`— ${from}`}
        </div>
      ) : null}

      <div
        style={{
          position: "absolute",
          left: u(B.padX),
          bottom: u(B.padY),
          fontSize: u(B.footer.fontSize),
          fontWeight: B.footer.weight,
          letterSpacing: u(B.footer.letterSpacing),
          color: design.mutedColor,
          display: "flex",
        }}
      >
        vonscent.mn
      </div>
    </div>
  );
}
