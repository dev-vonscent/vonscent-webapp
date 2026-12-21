"use client";

/**
 * E-commerce event tracking (todo №25): one call fans out to GA4 and Meta
 * Pixel. Both scripts are optional (env-gated in Analytics), so every call is
 * guarded — with neither configured this is a no-op.
 */

interface TrackedItem {
  id: string;
  name: string;
  brand?: string;
  price: number;
  quantity?: number;
}

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

function ga(event: string, params: Record<string, unknown>) {
  window.gtag?.("event", event, params);
}

function pixel(
  event: string,
  params: Record<string, unknown>,
  eventId?: string,
) {
  if (eventId) window.fbq?.("track", event, params, { eventID: eventId });
  else window.fbq?.("track", event, params);
}

// GA4 has no MNT (support.google.com/analytics/answer/9796179), so an MNT
// value never reaches revenue reports. GA gets the ₮ amount labelled "USD"
// with the property currency also USD — no conversion happens and the
// numbers stay exact ₮ ("$145,000" in reports reads as 145,000₮).
// Pixel keeps the real code.
const GA_CURRENCY = "USD";
const PIXEL_CURRENCY = "MNT";

function gaItems(items: TrackedItem[]) {
  return items.map((i) => ({
    item_id: i.id,
    item_name: i.name,
    item_brand: i.brand,
    price: i.price,
    quantity: i.quantity ?? 1,
  }));
}

export function trackViewItem(item: TrackedItem) {
  ga("view_item", {
    currency: GA_CURRENCY,
    value: item.price,
    items: gaItems([item]),
  });
  pixel("ViewContent", {
    content_ids: [item.id],
    content_name: item.name,
    content_type: "product",
    value: item.price,
    currency: PIXEL_CURRENCY,
  });
}

export function trackAddToCart(item: TrackedItem) {
  const value = item.price * (item.quantity ?? 1);
  ga("add_to_cart", { currency: GA_CURRENCY, value, items: gaItems([item]) });
  pixel("AddToCart", {
    content_ids: [item.id],
    content_name: item.name,
    content_type: "product",
    value,
    currency: PIXEL_CURRENCY,
  });
}

/**
 * Олон мөр нэг дор сагсанд орох үйлдэл («Бүгдийг сагслах», «Дахин захиалах»)
 * — мөр бүрт тусдаа биш, нэг AddToCart event.
 */
export function trackAddToCartMany(items: TrackedItem[]) {
  if (items.length === 0) return;
  const value = items.reduce((sum, i) => sum + i.price * (i.quantity ?? 1), 0);
  ga("add_to_cart", { currency: GA_CURRENCY, value, items: gaItems(items) });
  pixel("AddToCart", {
    content_ids: items.map((i) => i.id),
    content_type: "product",
    num_items: items.reduce((n, i) => n + (i.quantity ?? 1), 0),
    value,
    currency: PIXEL_CURRENCY,
  });
}

export function trackBeginCheckout(items: TrackedItem[], value: number) {
  ga("begin_checkout", { currency: GA_CURRENCY, value, items: gaItems(items) });
  pixel("InitiateCheckout", {
    content_ids: items.map((i) => i.id),
    num_items: items.reduce((n, i) => n + (i.quantity ?? 1), 0),
    value,
    currency: PIXEL_CURRENCY,
  });
}

export function trackPurchase(
  orderNo: string,
  items: TrackedItem[],
  value: number,
  opts: { giftCard?: boolean } = {},
) {
  ga("purchase", {
    transaction_id: orderNo,
    currency: GA_CURRENCY,
    value,
    items: gaItems(items),
  });
  // eventID = order_no: серверийн CAPI Purchase (lib/meta/capi.ts) ижил
  // id-тай тул Meta хоёуланг нь хүлээн авбал нэг л удаа тоолно.
  pixel(
    "Purchase",
    {
      content_ids: [...new Set(items.map((i) => i.id))],
      content_type: "product",
      // Бэлгийн картын борлуулалт — CAPI-тэй ижил тэмдэглэгээ (capi.ts).
      ...(opts.giftCard ? { content_category: "gift_card" } : {}),
      num_items: items.reduce((n, i) => n + (i.quantity ?? 1), 0),
      value,
      currency: PIXEL_CURRENCY,
    },
    orderNo,
  );
}

/** Чатын товч дарагдсан тоо — хэдэн хүн админтай холбогдохыг оролдсоныг хэмжинэ. */
export function trackChatOpen() {
  ga("chat_open", {});
}
