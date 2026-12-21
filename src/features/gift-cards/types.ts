import type { GiftCardStatus } from "@/db/types";
import type { GiftSendStatus } from "./send-status";
import type { StoredOverlayColors } from "./layout";

/** Картын загвар — карт зурахад хэрэгтэй бүхэн (0179 `gift_card_designs`). */
export interface GiftCardDesign {
  id: string;
  title: string;
  heading: string;
  defaultMessage: string | null;
  /** Нүүрний дэвсгэр зураг (текстгүй, 1200×756) — байхгүй бол `bgColor`. */
  imageUrl: string | null;
  /**
   * Мэндчилгээний (ар) талын дэвсгэр зураг (текстгүй, 1200×756,
   * `back_image_path`) — байхгүй бол `bgColor` + хүрээ.
   */
  backImageUrl: string | null;
  /**
   * Зураггүй талын цул дэвсгэр (fallback) — админд засагдахгүй болсон ч
   * хуучин/зураггүй загварт хэрэгтэй тул хадгална.
   */
  bgColor: string;
  /** Overlay өнгө тохируулаагүй элементийн fallback (`resolveOverlayColors`). */
  textColor: string;
  mutedColor: string;
  accentColor: string | null;
  /**
   * Кодоор давхарлах элемент бүрийн өнгө, тал тусдаа (0233). null бол
   * бүгд дээрх 3 өнгөнөөс fallback.
   */
  overlayColors: StoredOverlayColors | null;
}

/** Картын нүүрэнд бичигдэх текст (код ОРОХГҮЙ — зураг хуваалцагдана). */
export interface GiftCardFaceText {
  amount: number;
  recipientName: string;
  message: string;
  fromName: string;
}

/**
 * `/gift/[token]` — хүлээн авагчийн харах хэсэг. Token нь эрх; код энд
 * байхгүй (холбоос дамжиж болно, код нь нэг удаа оноо болох нууц).
 */
export interface GiftCardPublicView extends GiftCardFaceText {
  token: string;
  status: GiftCardStatus;
  expiresAt: string | null;
  design: GiftCardDesign;
  /** Нэвтэрсэн хэрэглэгч өөрөө оноо болгосон эсэх. */
  redeemedByViewer: boolean;
  /** Нэвтэрсэн хэрэглэгч энэ картыг худалдаж авсан эсэх (өөрөө бүү ав). */
  viewerIsBuyer: boolean;
  redeemedAt: string | null;
}

/** «Миний бэлгийн карт» — худалдан авсан ба хүлээн авсан. */
export interface MyGiftCard extends GiftCardFaceText {
  id: string;
  role: "bought" | "received";
  status: GiftCardStatus;
  design: GiftCardDesign;
  /** Зөвхөн худалдан авагчид, ашиглагдаагүй үед (хуваалцах). */
  code: string | null;
  token: string | null;
  recipientEmail: string | null;
  /** Товлосон илгээлт (худалдан авагчид). */
  sendAt: string | null;
  sentAt: string | null;
  /**
   * Хүлээн авагчийн имэйлийн төлөв (`send-status.ts`, амжилтын хуудастай нэг
   * дүрэм) — зөвхөн худалдан авагчид. Сервер тооцно; raw алдаа client руу
   * гарахгүй.
   */
  sendStatus: GiftSendStatus | null;
  issuedAt: string | null;
  expiresAt: string | null;
  redeemedAt: string | null;
  points: number | null;
  orderId: string;
  createdAt: string;
}
