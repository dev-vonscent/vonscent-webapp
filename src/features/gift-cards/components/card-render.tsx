import type { CSSProperties, ReactNode } from "react";
import type { GiftCardDesign, GiftCardFaceText } from "../types";
import {
  BACK_LAYOUT as B,
  FRONT_LAYOUT as L,
  clampText,
  money,
  type CardUnit,
} from "../layout";

/**
 * Бэлгийн картын нүүр (`GiftCardFront`) ба мэндчилгээний ар тал
 * (`GiftCardMessageBack`)-ын НЭГ renderer — DOM preview (`GiftCardFace`) ба PNG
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

function Ring({
  r,
  stroke,
  color,
  opacity,
  u,
}: {
  r: number;
  stroke: number;
  color: string;
  opacity?: number;
  u: CardUnit;
}) {
  // SVG-ийн stroke зураасны голоор, inset сүүдэр дотогшоо — хайрцгийг
  // stroke/2-оор томруулж төвийг нь ижил байлгана.
  const size = 2 * r + stroke;
  return (
    <div
      style={{
        position: "absolute",
        left: u(L.rings.cx - size / 2),
        top: u(L.rings.cy - size / 2),
        width: u(size),
        height: u(size),
        borderRadius: "50%",
        // `border` биш: сайтын globals.css бүх border-ийг transparent
        // !important болгодог. Inset сүүдэр DOM ба satori хоёуланд зурагдана.
        boxShadow: `inset 0 0 0 ${u(stroke)} ${color}`,
        ...(opacity !== undefined && { opacity }),
        display: "flex",
      }}
    />
  );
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
  text: GiftCardFaceText;
  u: CardUnit;
  /** Дэвсгэр зураг (бүтэн дүүргэнэ). Байхгүй бол цул өнгө + тойрог. */
  background?: ReactNode;
  /** `FRONT_LAYOUT.logo.height` өндөртэй лого. */
  logo: ReactNode;
  /** PNG-д заавал (satori-д удамшил байхгүй); DOM сайтын фонтоос удамшина. */
  fontFamily?: string;
}) {
  const recipient = clampText(text.recipientName, L.recipient.maxChars);
  const message = clampText(
    text.message.trim() || design.defaultMessage || "",
    L.message.maxChars,
  );
  const from = clampText(text.fromName, L.from.maxChars);
  const heading = clampText(design.heading, L.heading.maxChars);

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
      {background ?? (
        <>
          <Ring
            u={u}
            r={L.rings.inner.r}
            stroke={L.rings.inner.stroke}
            color={design.accentColor ?? design.mutedColor}
          />
          <Ring
            u={u}
            r={L.rings.outer.r}
            stroke={L.rings.outer.stroke}
            color={design.mutedColor}
            opacity={L.rings.outer.opacity}
          />
        </>
      )}

      <div
        style={{
          position: "absolute",
          left: u(L.padX),
          top: u(L.padY),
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
          top: u(L.padY),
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
          width: u(L.body.width),
          display: "flex",
          flexDirection: "column",
        }}
      >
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
        {recipient ? (
          <div
            style={{
              ...clampLines(L.recipient.maxLines),
              marginTop: u(L.recipient.marginTop),
              fontSize: u(L.recipient.fontSize),
              fontWeight: L.recipient.weight,
            }}
          >
            {`${recipient} танд,`}
          </div>
        ) : null}
        {message ? (
          <div
            style={{
              ...clampLines(L.message.maxLines),
              marginTop: u(L.message.marginTop),
              maxWidth: u(L.message.maxWidth),
              fontSize: u(L.message.fontSize),
              lineHeight: L.message.lineHeight,
              color: design.mutedColor,
              overflowWrap: "break-word",
              wordBreak: "break-word",
            }}
          >
            {message}
          </div>
        ) : null}
        {from ? (
          <div
            style={{
              marginTop: u(L.from.marginTop),
              fontSize: u(L.from.fontSize),
              color: design.mutedColor,
              display: "flex",
              whiteSpace: "nowrap",
              minWidth: 0,
            }}
          >
            <span style={{ flexShrink: 0 }}>{"Илгээгч:\u00a0"}</span>
            <span
              style={{
                fontWeight: L.from.weight,
                color: design.textColor,
                overflow: "hidden",
                textOverflow: "ellipsis",
                minWidth: 0,
              }}
            >
              {from}
            </span>
          </div>
        ) : null}
      </div>

      <div
        style={{
          position: "absolute",
          left: u(L.padX),
          bottom: u(L.padY),
          fontSize: u(L.footer.fontSize),
          fontWeight: L.footer.weight,
          color: design.mutedColor,
          display: "flex",
        }}
      >
        vonscent.mn
      </div>
    </div>
  );
}

function BackRow({
  label,
  value,
  design,
  u,
}: {
  label: string;
  value: string;
  design: GiftCardDesign;
  u: CardUnit;
}) {
  const r = B.rows;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        whiteSpace: "nowrap",
        lineHeight: r.lineHeight,
        minWidth: 0,
      }}
    >
      <span
        style={{
          width: u(r.labelWidth),
          flexShrink: 0,
          fontSize: u(r.labelSize),
          color: design.mutedColor,
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontSize: u(r.valueSize),
          fontWeight: r.valueWeight,
          // Хоосон (preview-д бичиж амжаагүй) бол зураасыг бүдэг.
          color: value ? design.textColor : design.mutedColor,
          overflow: "hidden",
          textOverflow: "ellipsis",
          minWidth: 0,
        }}
      >
        {value || "—"}
      </span>
    </div>
  );
}

/**
 * Ар тал — мэндчилгээ. Загварын цул өнгө (дэвсгэр зураг нь нүүрнийх), нимгэн
 * хүрээ, Хэнд / Хэнээс, мэндчилгээ (5 мөр хүртэл). Код, QR, token ХЭЗЭЭ Ч
 * энд орохгүй — PNG нь хуваалцагдана.
 */
export function GiftCardMessageBack({
  design,
  text,
  u,
  logo,
  fontFamily,
  messageFontFamily,
}: {
  design: GiftCardDesign;
  text: GiftCardFaceText;
  u: CardUnit;
  /** `BACK_LAYOUT.logo.height` өндөртэй лого. */
  logo: ReactNode;
  fontFamily?: string;
  /**
   * Зөвхөн мэндчилгээний текстийн фонт (Caveat → Inter). DOM
   * `GIFT_MESSAGE_FONT_FAMILY`, PNG `GIFT_MESSAGE_OG_FONT_FAMILY`.
   */
  messageFontFamily?: string;
}) {
  const recipient = clampText(text.recipientName, B.rows.maxChars);
  const from = clampText(text.fromName, B.rows.maxChars);
  const message = clampText(
    text.message.trim() || design.defaultMessage || "",
    B.message.maxChars,
  );
  const line = design.accentColor ?? design.mutedColor;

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
      <div
        style={{
          position: "absolute",
          left: u(B.frame.inset),
          top: u(B.frame.inset),
          right: u(B.frame.inset),
          bottom: u(B.frame.inset),
          borderRadius: u(B.frame.radius),
          boxShadow: `inset 0 0 0 ${u(B.frame.stroke)} ${line}`,
          opacity: B.frame.opacity,
          display: "flex",
        }}
      />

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
          fontSize: u(B.amount.fontSize),
          fontWeight: B.amount.weight,
          fontVariantNumeric: "tabular-nums",
          display: "flex",
        }}
      >
        {money(text.amount)}
      </div>

      <div
        style={{
          position: "absolute",
          left: u(B.padX),
          right: u(B.padX),
          top: u(B.rows.top),
          display: "flex",
          flexDirection: "column",
          gap: u(B.rows.gap),
        }}
      >
        <BackRow label="Хэнд" value={recipient} design={design} u={u} />
        <BackRow label="Хэнээс" value={from} design={design} u={u} />
      </div>

      <div
        style={{
          position: "absolute",
          left: u(B.padX),
          right: u(B.padX),
          top: u(B.divider.top),
          height: u(B.divider.stroke),
          backgroundColor: line,
          opacity: B.divider.opacity,
          display: "flex",
        }}
      />

      {message ? (
        <div
          style={{
            ...clampLines(B.message.maxLines),
            position: "absolute",
            left: u(B.padX),
            top: u(B.message.top),
            width: u(B.message.width),
            fontSize: u(B.message.fontSize),
            lineHeight: B.message.lineHeight,
            fontWeight: B.message.weight,
            ...(messageFontFamily && { fontFamily: messageFontFamily }),
            overflowWrap: "break-word",
            wordBreak: "break-word",
          }}
        >
          {message}
        </div>
      ) : null}

      <div
        style={{
          position: "absolute",
          left: u(B.padX),
          bottom: u(B.padY),
          fontSize: u(B.footer.fontSize),
          fontWeight: B.footer.weight,
          color: design.mutedColor,
          display: "flex",
        }}
      >
        vonscent.mn
      </div>
    </div>
  );
}
