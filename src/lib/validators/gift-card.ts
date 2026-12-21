import { z } from "zod";
import { ubDayFromNow } from "@/lib/time";
import {
  GIFT_CARD_AMOUNTS,
  GIFT_CARD_LIMITS,
  type GiftCardAmount,
} from "@/lib/constants";
import { OVERLAY_COLOR_KEYS } from "@/features/gift-cards/layout";

/**
 * Бэлгийн карт (0179, gift-cards-plan §2.1). Client form (zodResolver) ба
 * `/api/gift-cards/orders` хоёулаа энийг ашиглана; DB-ийн check нь гурав дахь
 * давхарга.
 *
 * `delivery`:
 *   email     → хүлээн авагчийн имэйл рүү төлбөр орсон даруйд (cron хүлээхгүй)
 *   scheduled → сонгосон өдрийн 09:00 (УБ)-д (төрсөн өдөр г.м.)
 *
 * «Өөрөө өгнө» (`self`, имэйлгүй) шинэ худалдан авалтад хаалттай (клиент,
 * 2026-12-21) — сервер ч татгалзана. Өмнө нь ингэж авсан карт
 * (`recipient_email` null) хэвээр ажиллана: код, холбоос, оноо болгох.
 */
export const GIFT_CARD_DELIVERY = ["email", "scheduled"] as const;

/** Товлосон илгээлтийн цаг (УБ) ба хамгийн хол өдөр (код 1 жил хүчинтэй). */
export const GIFT_CARD_SEND_HOUR = 9;
export const GIFT_CARD_MAX_SCHEDULE_DAYS = 300;

/** "yyyy-MM-dd" (УБ) → тэр өдрийн 09:00 УБ, ISO. */
export function giftCardSendAt(day: string): string {
  return `${day}T${String(GIFT_CARD_SEND_HOUR).padStart(2, "0")}:00:00+08:00`;
}
export type GiftCardDelivery = (typeof GIFT_CARD_DELIVERY)[number];

export const giftCardPurchaseSchema = z
  .object({
    amount: z
      .number({ invalid_type_error: "Дүнгээ сонгоно уу." })
      .int()
      .refine((v) => GIFT_CARD_AMOUNTS.includes(v as GiftCardAmount), {
        message: "Дүнгээ сонгоно уу.",
      }),
    designId: z
      .string()
      .regex(/^[a-z0-9-]{2,40}$/u, "Картын загвараа сонгоно уу."),
    recipientName: z
      .string()
      .trim()
      .min(1, "Хүлээн авагчийн нэрийг бичнэ үү.")
      .max(
        GIFT_CARD_LIMITS.recipientName,
        `Нэр ${GIFT_CARD_LIMITS.recipientName} тэмдэгтээс хэтрэхгүй.`,
      ),
    message: z
      .string()
      .trim()
      .max(
        GIFT_CARD_LIMITS.message,
        `Мэндчилгээ ${GIFT_CARD_LIMITS.message} тэмдэгтээс хэтрэхгүй.`,
      ),
    fromName: z
      .string()
      .trim()
      .min(1, "Хэнээс гэдгийг бичнэ үү.")
      .max(
        GIFT_CARD_LIMITS.fromName,
        `Нэр ${GIFT_CARD_LIMITS.fromName} тэмдэгтээс хэтрэхгүй.`,
      ),
    delivery: z.enum(GIFT_CARD_DELIVERY),
    recipientEmail: z.string().trim().max(254),
    /** "yyyy-MM-dd" (УБ) — зөвхөн `scheduled` үед. */
    sendDay: z.string().trim(),
    /** Идемпотентын түлхүүр — давхар дарахад нэг л захиалга (0087). */
    requestId: z.string().uuid().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.delivery === "scheduled") {
      const min = ubDayFromNow(1);
      const max = ubDayFromNow(GIFT_CARD_MAX_SCHEDULE_DAYS);
      if (!/^\d{4}-\d{2}-\d{2}$/u.test(v.sendDay)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["sendDay"],
          message: "Илгээх өдрөө сонгоно уу.",
        });
      } else if (v.sendDay < min || v.sendDay > max) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["sendDay"],
          message: "Маргаашаас хойш 300 хоногийн дотор өдөр сонгоно уу.",
        });
      }
    }
    if (!v.recipientEmail) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recipientEmail"],
        message: "Хүлээн авагчийн имэйлийг бичнэ үү.",
      });
    } else if (!z.string().email().safeParse(v.recipientEmail).success) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recipientEmail"],
        message: "Имэйл хаяг буруу байна.",
      });
    }
  });

export type GiftCardPurchaseInput = z.infer<typeof giftCardPurchaseSchema>;

/**
 * Оноо болгох: холбоосын `token` эсвэл гараар бичсэн `code`-ийн аль нэг.
 * Кодыг жижиг үсэг, зай, зураастай бичсэн ч SQL өөрөө цэвэрлэнэ.
 */
export const giftCardRedeemSchema = z
  .object({
    code: z.string().trim().max(32).optional(),
    token: z
      .string()
      .regex(/^[0-9a-f]{32}$/u)
      .optional(),
  })
  .refine((v) => Boolean(v.token || v.code), {
    message: "Бэлгийн кодоо бичнэ үү.",
    path: ["code"],
  });

export type GiftCardRedeemInput = z.infer<typeof giftCardRedeemSchema>;

// ── Админ (gift-cards-plan §5.1) ──────────────────────────────────────────

export const giftCardResendSchema = z.object({
  email: z.string().trim().email("Имэйл хаяг буруу байна.").max(254),
});

const hex = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/u, "Өнгийг #RRGGBB хэлбэрээр бичнэ үү.");

/** Overlay элемент бүрийн өнгө (0233) — мэдэгдэх түлхүүр л, HEX заавал. */
const overlaySide = <K extends string>(keys: readonly K[]) =>
  z
    .object(
      Object.fromEntries(keys.map((k) => [k, hex.optional()])) as Record<
        K,
        z.ZodOptional<typeof hex>
      >,
    )
    .strict();

export const giftCardOverlayColorsSchema = z
  .object({
    front: overlaySide(OVERLAY_COLOR_KEYS.front).optional(),
    back: overlaySide(OVERLAY_COLOR_KEYS.back).optional(),
  })
  .strict();

export const giftCardDesignSchema = z.object({
  title: z.string().trim().min(1, "Нэрээ бичнэ үү.").max(40),
  heading: z.string().trim().min(1, "Гарчгаа бичнэ үү.").max(60),
  defaultMessage: z.string().trim().max(GIFT_CARD_LIMITS.message),
  /** Storage-ийн public URL эсвэл хоосон (зураггүй — цул өнгө). */
  imageUrl: z.string().trim().url().nullable(),
  /**
   * Ар талын дэвсгэр. Орхивол (хуучин client) `back_image_path` хөндөгдөхгүй;
   * null бол хасна.
   */
  backImageUrl: z.string().trim().url().nullable().optional(),
  /**
   * Хуучин 3 өнгө — админ UI-гаас хассан (BG picker байхгүй). Орхивол
   * (шинэ client) баганыг хөндөхгүй: зураггүй загварын fallback хэвээр.
   */
  bgColor: hex.optional(),
  textColor: hex.optional(),
  mutedColor: hex.optional(),
  accentColor: hex.nullable().optional(),
  /** Орхивол (хуучин client) `overlay_colors` хөндөгдөхгүй. */
  overlayColors: giftCardOverlayColorsSchema.optional(),
  sortOrder: z.number().int().min(0).max(10000),
  isActive: z.boolean(),
});

export type GiftCardDesignInput = z.infer<typeof giftCardDesignSchema>;
