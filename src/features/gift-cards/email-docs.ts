import type { EmailDoc } from "@/lib/email/layout";
import { emailAssetUrl } from "@/lib/email/asset-url";
import { formatDate } from "@/lib/format";
import type { GiftCardRow } from "@/db/types";
import { formatGiftAmount, giftUrl } from "./lib";

/**
 * Бэлгийн картын имэйлийн агуулга (gift-cards-plan §6.1) — цэвэр функц, тест
 * ба урьдчилан харахад. Илгээх нь `email.ts`.
 */
const STEPS = [
  "«Бэлгээ авах» товч дээр дарна (эсвэл доорх QR-ийг утсаараа уншуулна).",
  "Утасны дугаараараа бүртгүүлнэ — SMS-ээр баталгаажна, хэдхэн секунд.",
  "Картын дүн V point болж дансанд тань орно (1 оноо = 1₮). Үнэртэн сонгоод төлбөр төлөхдөө «V point ашиглах»-ыг сонгоорой.",
];

/** Товлосон өдөр: «2026.12.01 09:00». */
export function formatSendAt(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString("en-CA", { timeZone: "Asia/Ulaanbaatar" });
  const time = d.toLocaleTimeString("en-GB", {
    timeZone: "Asia/Ulaanbaatar",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${day.replaceAll("-", ".")} ${time}`;
}

export function recipientEmail(
  card: Pick<
    GiftCardRow,
    | "token"
    | "amount"
    | "from_name"
    | "recipient_name"
    | "message"
    | "code"
    | "expires_at"
  >,
  siteUrl: string,
): { subject: string; doc: EmailDoc } {
  const link = giftUrl(card.token, siteUrl);
  const amount = formatGiftAmount(card.amount);
  return {
    subject: `${card.from_name} танд Vonscent-ийн бэлгийн карт илгээлээ`,
    doc: {
      preheader: `${amount}-ийн үнэрийн бэлэг таныг хүлээж байна`,
      hero: {
        // Нүүр = анхдагч `/image` (OG-той нэг URL — CDN кэш давхардахгүй).
        src: emailAssetUrl(siteUrl, `/api/gift-cards/${card.token}/image`),
        alt: `Vonscent бэлгийн карт — ${amount}`,
        width: 504,
        height: 318,
        href: link,
        // Мэндчилгээний ар тал (код, QR-гүй — код доор тусдаа HTML-ээр).
        secondary: {
          src: emailAssetUrl(
            siteUrl,
            `/api/gift-cards/${card.token}/image?side=back`,
          ),
          alt: `${card.from_name}-ийн мэндчилгээ: ${card.message || "бэлгийн карт"}`,
        },
      },
      heading: `${card.recipient_name}, танд бэлэг ирлээ`,
      paragraphs: [
        `${card.from_name} танд Vonscent-ээс ${amount}-ийн бэлгийн карт илгээлээ. ` +
          "Картын дүн V point болж таны дансанд орох бөгөөд хүссэн үнэртнээ өөрөө сонгоно.",
      ],
      note: card.message ? `«${card.message}» — ${card.from_name}` : undefined,
      cta: { label: "Бэлгээ авах", href: link },
      code: { label: "Эсвэл кодоо гараар оруулна", value: card.code },
      steps: { title: "Хэрхэн ашиглах вэ", items: STEPS },
      qr: {
        src: emailAssetUrl(siteUrl, `/api/gift-cards/${card.token}/qr`),
        alt: "Бэлгийн холбоосын QR",
        caption:
          "Имэйлээ компьютерээс нээсэн бол утсаараа уншуулаад шууд нээгээрэй.",
      },
      footerNotes: [
        card.expires_at
          ? `Кодыг ${formatDate(card.expires_at)} хүртэл оноо болгох боломжтой. Оноо болсны дараа хугацаагүй.`
          : "Кодыг 1 жилийн дотор оноо болгох боломжтой. Оноо болсны дараа хугацаагүй.",
        "Асуулт байвал энэ имэйлд хариу бичээрэй — бид туслая.",
      ],
    },
  };
}

export type GiftReminderKind = "unused" | "expiry_30" | "expiry_7";

/**
 * Сануулга (gift-cards-plan §6.3) — нэг карт тутамд төрөл бүр нэг удаа.
 * Код, холбоос, хугацааг дахин өгнө: анхны имэйл spam-д унасан байж болно.
 */
export function reminderEmail(
  card: Pick<
    GiftCardRow,
    "token" | "amount" | "from_name" | "recipient_name" | "code" | "expires_at"
  >,
  kind: GiftReminderKind,
  siteUrl: string,
): { subject: string; doc: EmailDoc } {
  const link = giftUrl(card.token, siteUrl);
  const amount = formatGiftAmount(card.amount);
  const until = card.expires_at ? formatDate(card.expires_at) : null;
  const subject =
    kind === "unused"
      ? `${card.recipient_name}, таны бэлэг хүлээж байна`
      : `Бэлгийн картын хугацаа ${kind === "expiry_7" ? "7" : "30"} хоногийн дараа дуусна`;
  const lead =
    kind === "unused"
      ? `${card.from_name} танд ${amount}-ийн бэлгийн карт илгээсэн боловч хараахан ашиглаагүй байна. Нэг товчоор V point болгоод хүссэн үнэртнээ сонгоорой.`
      : `Танд ирсэн ${amount}-ийн бэлгийн картыг (илгээгч: ${card.from_name}) ${until ?? "удахгүй"} хүртэл оноо болгох боломжтой. Хугацаа дуусвал карт хүчингүй болно.`;
  return {
    subject,
    doc: {
      preheader:
        kind === "unused"
          ? `${amount}-ийн бэлгийн карт таныг хүлээж байна`
          : `${until ?? ""} хүртэл оноо болгоорой`,
      heading:
        kind === "unused"
          ? "Таны бэлэг хүлээж байна"
          : "Бэлгийн картын хугацаа дуусах гэж байна",
      paragraphs: [lead],
      cta: { label: "Бэлгээ авах", href: link },
      code: { label: "Эсвэл кодоо гараар оруулна", value: card.code },
      steps: { title: "Хэрхэн ашиглах вэ", items: STEPS },
      footerNotes: [
        "Оноо болсны дараа хугацаагүй — хүссэн үедээ зарцуулна.",
        "Асуулт байвал энэ имэйлд хариу бичээрэй — бид туслая.",
      ],
    },
  };
}

/**
 * Худалдан авагчид — хүлээн авагч картыг V point болгосон (0210). Кодгүй:
 * карт аль хэдийн ашиглагдсан.
 */
export function buyerRedeemedEmail(
  card: Pick<GiftCardRow, "token" | "amount" | "recipient_name">,
  siteUrl: string,
): { subject: string; doc: EmailDoc } {
  const base = siteUrl.replace(/\/+$/u, "");
  const amount = formatGiftAmount(card.amount);
  return {
    subject: `${card.recipient_name} бэлгийн картаа хүлээн авлаа`,
    doc: {
      preheader: `${amount}-ийн бэлэг тань хүлээн авагдлаа`,
      hero: {
        src: emailAssetUrl(siteUrl, `/api/gift-cards/${card.token}/image`),
        alt: `Бэлгийн карт — ${amount}`,
        width: 504,
        height: 318,
      },
      heading: "Бэлэг тань хүлээн авагдлаа",
      paragraphs: [
        `${card.recipient_name} таны илгээсэн ${amount}-ийн бэлгийн картыг ашиглаж, ` +
          "картын дүн V point болж түүний дансанд орлоо. Бэлэглэсэнд баярлалаа!",
      ],
      cta: { label: "Миний бэлгийн карт", href: `${base}/account/gift-cards` },
      footerNotes: ["Асуулт байвал энэ имэйлд хариу бичээрэй — бид туслая."],
    },
  };
}

export type BuyerExpiryKind = "expiry_30" | "expiry_7";

/**
 * «Өөрөө өгнө» (хүлээн авагчийн имэйлгүй) карт хугацаа дуусах гэж байна —
 * худалдан авагчид (0210). Хүлээн авагчид сануулга очих зам байхгүй тул
 * худалдан авагч л кодоо дамжуулж чадна.
 */
export function buyerExpiryEmail(
  card: Pick<
    GiftCardRow,
    "token" | "amount" | "recipient_name" | "code" | "expires_at"
  >,
  kind: BuyerExpiryKind,
  siteUrl: string,
): { subject: string; doc: EmailDoc } {
  const link = giftUrl(card.token, siteUrl);
  const base = siteUrl.replace(/\/+$/u, "");
  const amount = formatGiftAmount(card.amount);
  const until = card.expires_at ? formatDate(card.expires_at) : null;
  const days = kind === "expiry_7" ? "7" : "30";
  return {
    subject: `${card.recipient_name}-д зориулсан бэлгийн карт ${days} хоногийн дараа дуусна`,
    doc: {
      preheader: `${until ?? ""} хүртэл оноо болгох ёстой`,
      heading: "Бэлгийн картын хугацаа дуусах гэж байна",
      paragraphs: [
        `${card.recipient_name}-д зориулж авсан ${amount}-ийн бэлгийн карт хараахан ашиглагдаагүй байна. ` +
          `${until ?? "Удахгүй"} хүртэл оноо болгоогүй бол карт хүчингүй болно.`,
        "Холбоос эсвэл кодоо хүлээн авагчдаа дамжуулаарай.",
      ],
      cta: { label: "Бэлгийн холбоос", href: link },
      code: { label: "Бэлгийн код", value: card.code },
      footerNotes: [
        `Картаа ${base}/account/gift-cards хуудаснаас харж, имэйлээр илгээх боломжтой.`,
        "Бэлгийн картыг буцаах боломжгүй.",
      ],
    },
  };
}
