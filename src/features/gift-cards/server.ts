import "server-only";
import { cache } from "react";

import { createAdminClient } from "@/lib/supabase/admin";
import { publicUrl } from "@/lib/storage/storage";
import type { GiftCardDesignRow, GiftCardRow } from "@/db/types";
import type { GiftCardDesign, GiftCardPublicView, MyGiftCard } from "./types";
import { parseOverlayColors } from "./layout";
import { MAX_AUTO_SENDS } from "./email";
import {
  giftSendStatus,
  maskEmail,
  type GiftSendFields,
  type GiftSendStatus,
} from "./send-status";

/**
 * Бэлгийн картын уншилт (0179). `gift_cards`-д RLS эрх байхгүй — бүгд service
 * role-оор, эрх шалгалт энд (buyer/redeemer) эсвэл token-оор.
 */

const DESIGN_SELECT =
  "id, title, heading, default_message, image_path, back_image_path, bg_color, text_color, muted_color, accent_color, overlay_colors, sort_order, is_active";

function toDesign(row: GiftCardDesignRow): GiftCardDesign {
  return {
    id: row.id,
    title: row.title,
    heading: row.heading,
    defaultMessage: row.default_message,
    imageUrl: row.image_path ? publicUrl(row.image_path) : null,
    backImageUrl: row.back_image_path ? publicUrl(row.back_image_path) : null,
    bgColor: row.bg_color,
    textColor: row.text_color,
    mutedColor: row.muted_color,
    accentColor: row.accent_color,
    overlayColors: parseOverlayColors(row.overlay_colors),
  };
}

/** Идэвхтэй загварууд, эрэмбээр. */
/**
 * Идэвхтэй загварууд. `cache`: `/gift-cards/[id]`-ийн `generateMetadata` ба
 * page нэг хүсэлтэд хоёулаа дууддаг — DB-д нэг л удаа очно.
 */
export const getGiftCardDesigns = cache(
  async function getGiftCardDesigns(): Promise<GiftCardDesign[]> {
    const supabase = createAdminClient();
    if (!supabase) return [];
    const { data } = await supabase
      .from("gift_card_designs")
      .select(DESIGN_SELECT)
      .eq("is_active", true)
      .order("sort_order");
    return ((data as GiftCardDesignRow[] | null) ?? []).map(toDesign);
  },
);

/** Идэвхгүй болсон ч хуучин карт өөрийн загвараараа зурагдана. */
async function designsByIds(
  supabase: NonNullable<ReturnType<typeof createAdminClient>>,
  ids: string[],
): Promise<Map<string, GiftCardDesign>> {
  if (ids.length === 0) return new Map();
  const { data } = await supabase
    .from("gift_card_designs")
    .select(DESIGN_SELECT)
    .in("id", [...new Set(ids)]);
  return new Map(
    ((data as GiftCardDesignRow[] | null) ?? []).map((r) => [
      r.id,
      toDesign(r),
    ]),
  );
}

/** Нэг загвар (идэвхгүй ч) — захиалгын мөрийн thumbnail. */
export async function getGiftCardDesign(
  id: string,
): Promise<GiftCardDesign | null> {
  const supabase = createAdminClient();
  if (!supabase) return null;
  return (await designsByIds(supabase, [id])).get(id) ?? null;
}

const FALLBACK_DESIGN: GiftCardDesign = {
  id: "classic",
  title: "Үндсэн",
  heading: "Танд зориулав",
  defaultMessage: null,
  imageUrl: null,
  backImageUrl: null,
  bgColor: "#0E1B3B",
  textColor: "#FFFFFF",
  mutedColor: "#B8C0D6",
  accentColor: "#C9A86A",
  overlayColors: null,
};

/**
 * `/gift/[token]` — нэвтрэлтгүй. Төлөгдөөгүй (`pending`) картыг байхгүй мэт
 * үзнэ: холбоос нь төлбөрөөс өмнө хаана ч очдоггүй.
 */
export async function getGiftCardByToken(
  token: string,
  viewerId: string | null,
): Promise<GiftCardPublicView | null> {
  if (!/^[0-9a-f]{32}$/u.test(token)) return null;
  const supabase = createAdminClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("gift_cards")
    .select(
      "token, status, amount, design_id, recipient_name, message, from_name, expires_at, redeemed_by, redeemed_at, buyer_id",
    )
    .eq("token", token)
    .maybeSingle();
  const row = data as Pick<
    GiftCardRow,
    | "token"
    | "status"
    | "amount"
    | "design_id"
    | "recipient_name"
    | "message"
    | "from_name"
    | "expires_at"
    | "redeemed_by"
    | "redeemed_at"
    | "buyer_id"
  > | null;
  if (!row || row.status === "pending") return null;
  const designs = await designsByIds(supabase, [row.design_id]);
  // Хугацаа дууссан ч cron хараахан ажиллаагүй бол — хэрэглэгчид үнэнийг.
  const expired =
    row.status === "active" &&
    row.expires_at !== null &&
    new Date(row.expires_at).getTime() <= Date.now();
  return {
    token: row.token,
    status: expired ? "expired" : row.status,
    amount: row.amount,
    recipientName: row.recipient_name,
    message: row.message ?? "",
    fromName: row.from_name,
    expiresAt: row.expires_at,
    design: designs.get(row.design_id) ?? FALLBACK_DESIGN,
    redeemedByViewer: viewerId !== null && row.redeemed_by === viewerId,
    viewerIsBuyer: viewerId !== null && row.buyer_id === viewerId,
    redeemedAt: row.redeemed_at,
  };
}

/** Миний худалдан авсан (төлөгдсөн) ба оноо болгосон картууд. */
export async function getMyGiftCards(userId: string): Promise<MyGiftCard[]> {
  const supabase = createAdminClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("gift_cards")
    .select("*")
    .or(`buyer_id.eq.${userId},redeemed_by.eq.${userId}`)
    .neq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(100);
  const rows = (data as GiftCardRow[] | null) ?? [];
  const designs = await designsByIds(
    supabase,
    rows.map((r) => r.design_id),
  );
  return rows
    .filter((r) => r.status !== "void")
    .map((r) => {
      const role = r.buyer_id === userId ? "bought" : "received";
      // Хугацаа өнгөрсөн ч өдрийн cron хараахан тэмдэглээгүй — хүлээн
      // авагчийн хуудастай (`getGiftCardByToken`) ижил үнэнийг харуулна.
      const status: GiftCardRow["status"] =
        r.status === "active" &&
        r.expires_at !== null &&
        new Date(r.expires_at).getTime() <= Date.now()
          ? "expired"
          : r.status;
      // Код/холбоосыг зөвхөн худалдан авагчид, ашиглагдаагүй үед — оноо
      // болсон кодыг дахин хуваалцах шалтгаан байхгүй.
      const shareable = role === "bought" && status === "active";
      return {
        id: r.id,
        role,
        status,
        amount: r.amount,
        recipientName: r.recipient_name,
        message: r.message ?? "",
        fromName: r.from_name,
        design: designs.get(r.design_id) ?? FALLBACK_DESIGN,
        code: shareable ? r.code : null,
        token: shareable ? r.token : null,
        recipientEmail: role === "bought" ? r.recipient_email : null,
        sendAt: role === "bought" ? r.send_at : null,
        sentAt: r.sent_at,
        // Хугацаа өнгөрсөн бол `status`-ыг дээрхээр засаж өгнө — саармаг.
        sendStatus:
          role === "bought"
            ? giftSendStatus({ ...r, status }, MAX_AUTO_SENDS, Date.now())
            : null,
        issuedAt: r.issued_at,
        expiresAt: r.expires_at,
        redeemedAt: r.redeemed_at,
        points: r.points,
        orderId: r.order_id,
        createdAt: r.created_at,
      } satisfies MyGiftCard;
    });
}

/** Төлбөрийн хуудасны «төлөгдлөө» хэсэгт — захиалгын карт. */
export async function getOrderGiftCard(orderId: string): Promise<{
  recipientName: string;
  recipientEmail: string | null;
  sentAt: string | null;
  sendAt: string | null;
  /** «s***@gmail.com» — амжилтын хуудсанд бүтэн хаяг биш. */
  recipientEmailMasked: string | null;
  /** Хүлээн авагчийн имэйлийн төлөв (`send-status.ts`). */
  sendStatus: GiftSendStatus;
} | null> {
  const supabase = createAdminClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("gift_cards")
    .select(
      "recipient_name, recipient_email, send_at, sent_at, status, send_count, last_send_error, expires_at",
    )
    .eq("order_id", orderId)
    .maybeSingle();
  const row = data as (GiftSendFields & { recipient_name: string }) | null;
  return row
    ? {
        recipientName: row.recipient_name,
        recipientEmail: row.recipient_email,
        sentAt: row.sent_at,
        sendAt: row.send_at,
        recipientEmailMasked: row.recipient_email
          ? maskEmail(row.recipient_email)
          : null,
        sendStatus: giftSendStatus(row, MAX_AUTO_SENDS, Date.now()),
      }
    : null;
}

/**
 * Профайлын мөрийн төлөв: `total` = харагдах карт (худалдан авсан, хүлээн
 * авсан; төлөгдөөгүй/хүчингүй биш), `unsent` = худалдан авсан, идэвхтэй,
 * хүлээн авагч руу хараахан илгээгдээгүй (товлосон) карт.
 */
export async function getMyGiftCardSummary(
  userId: string,
): Promise<{ total: number; unsent: number }> {
  const supabase = createAdminClient();
  if (!supabase) return { total: 0, unsent: 0 };
  const { data } = await supabase
    .from("gift_cards")
    .select("buyer_id, status, recipient_email, sent_at, expires_at")
    .or(`buyer_id.eq.${userId},redeemed_by.eq.${userId}`)
    .not("status", "in", "(pending,void)")
    .limit(200);
  const rows =
    (data as
      | Pick<
          GiftCardRow,
          "buyer_id" | "status" | "recipient_email" | "sent_at" | "expires_at"
        >[]
      | null) ?? [];
  const now = Date.now();
  return {
    total: rows.length,
    unsent: rows.filter(
      (r) =>
        r.buyer_id === userId &&
        r.status === "active" &&
        r.recipient_email !== null &&
        r.sent_at === null &&
        (r.expires_at === null || new Date(r.expires_at).getTime() > now),
    ).length,
  };
}
