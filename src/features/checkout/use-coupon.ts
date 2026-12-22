"use client";

import * as React from "react";
import { isSupabaseConfigured } from "@/lib/env";
import {
  useCart,
  type CartCollection,
  type CartExtra,
  type CartItem,
} from "@/features/cart/store";
import type { AvailableCoupon } from "@/app/api/coupons/available/route";
import { useFeatureFlag } from "@/components/feature-flags";

const DEMO_MESSAGE = "Демо режимд купон ажиллахгүй.";
/**
 * Хэрэглэгч автоматаар тавьсан купоныг хассан эсэх — энэ таб дотор.
 *
 * Купон нь сагсны store-т persist хийгддэг тул хуудсыг дахин ачаалахад hook
 * шинээр эхэлж, хасуулсан купоноо дахин «өөрөө» тавьчихна. Хэрэглэгчийн
 * «хэрэггүй» гэсэн шийдвэрийг сесс дотор нь хадгална.
 */
const DISMISS_KEY = "vonscent-coupon-dismissed";

function readDismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function writeDismissed(on: boolean) {
  try {
    if (on) sessionStorage.setItem(DISMISS_KEY, "1");
    else sessionStorage.removeItem(DISMISS_KEY);
  } catch {
    // Private mode — шийдвэр зөвхөн энэ mount-д үлдэнэ.
  }
}

/**
 * Энэ сагсан дээр хамгийн их хэмнэдэг, ашиглаж болох купон. Тэнцвэл эхнийх —
 * сервер дуусах огноо ойрыг нь түрүүлж өгдөг тул эхлээд дуусах нь сонгогдоно.
 */
export function bestOffer(offers: AvailableCoupon[]): AvailableCoupon | null {
  let best: AvailableCoupon | null = null;
  for (const o of offers) {
    if (!o.eligible || o.discount <= 0) continue;
    if (!best || o.discount > best.discount) best = o;
  }
  return best;
}
/**
 * Одоогийн дүн дээрх купоны хөнгөлөлт.
 *
 * Хадгалсан `discount` нь шалгасан мөчийн дүнгийнх. Дүн өөрчлөгдөхөд сервер
 * дахин шалгаж дуустал хуучин тоо харагдаж, «Купон (10%)» мөр 10% таарахгүй
 * болсноос «Купон · КОД» болж гялсхийдэг байв (бэлгийн боодол солих үед).
 * Хувийн купон, дээд хязгаартаа хүрээгүй байсан бол `validate_coupon`-той
 * ижил томьёогоор (floor) шууд бодно — дээд хязгаар, доод дүнг дахин шалгалт
 * засна.
 */
export function couponDiscount(
  coupon: { discount: number; pct?: number | null; base?: number },
  subtotal: number,
): number {
  const { discount, pct, base } = coupon;
  const uncapped =
    pct != null &&
    pct > 0 &&
    base != null &&
    base > 0 &&
    discount === Math.floor((base * pct) / 100);
  const value = uncapped ? Math.floor((subtotal * pct) / 100) : discount;
  return Math.min(value, subtotal);
}

/**
 * Купонд хамрагдах дүн (0238): бүтэн (лацтай) үнэртэн купонд хамрагдахгүй.
 * Аль хувилбар хамрагдахгүйг сервер хэлнэ (`excluded`); тоо ширхэг
 * өөрчлөгдөхөд дахин шалгалт ирэхийг хүлээлгүй шууд бодно. Эцсийн дүнг
 * `place_order` ижил дүрмээр сангийн үнээр дахин бодно.
 */
export function couponBase(
  subtotal: number,
  extras: Pick<CartExtra, "extraVariantId" | "unitPrice" | "qty">[],
  excluded: readonly string[] | undefined,
): number {
  if (!excluded || excluded.length === 0) return subtotal;
  const out = extras.reduce(
    (sum, e) =>
      excluded.includes(e.extraVariantId) ? sum + e.unitPrice * e.qty : sum,
    0,
  );
  return Math.max(subtotal - out, 0);
}

/** Купон бодоход орох сагсны мөрүүд — checkout-д явах мөрүүдтэй ижил. */
export interface CouponCartLines {
  items: CartItem[];
  collections: CartCollection[];
  extras: CartExtra[];
}

/**
 * Серверт илгээх сагс (0238) — `/api/orders`-ийн мөртэй ижил хэлбэр, үнэгүй.
 * Туг асаалттай үед сервер дүнг үүгээр өөрөө бодно.
 */
export function couponCartPayload(lines: CouponCartLines) {
  return {
    items: lines.items.map((i) => ({
      productId: i.productId,
      variantId: i.variantId,
      ml: i.ml,
      qty: i.qty,
    })),
    collections: lines.collections.map((c) => ({
      collectionId: c.collectionId,
      type: c.type,
      ml: c.ml,
      qty: c.qty,
      memberVariantIds: c.members.map((m) => m.variantId),
    })),
    extras: lines.extras.map((e) => ({
      extraVariantId: e.extraVariantId,
      qty: e.qty,
    })),
  };
}

const NO_LINES: CouponCartLines = { items: [], collections: [], extras: [] };

const NETWORK_MESSAGE = "Алдаа гарлаа. Дахин оролдоно уу.";

/**
 * Купоны нэгдсэн логик — сагс, checkout хоёр адилхан хэрэглэнэ.
 *
 * Гол зүйл нь **дахин шалгах** хэсэг: сагсанд хадгалагдсан хөнгөлөлт нь
 * хэрэглэсэн мөчийн дүн дээр тооцогдсон зураг л байсан. Сагсанд бараа
 * нэмэх/хасах, мөр чагтнаас гаргах бүрд хувь хэмжээний купоны дүн хуучирч,
 * доод дүнд хүрэхээ болих ч тохиолдол гардаг — «Нийт төлөх» нь серверийн
 * бодох дүнгээс зөрдөг байсан. Тиймээс дүн хөдлөх тутам сервертэй дахин
 * шалгаж, хүчингүй болбол купоныг өөрөө хаяад шалтгааныг хэлнэ.
 *
 * Захиалга үүсэхэд хөнгөлөлтийг `place_order` дахин бодох тул энэ бүхэн
 * зөвхөн хэрэглэгчид харагдах дүнг л зөв байлгах зорилготой.
 *
 * `autoPickBest` — checkout дээр купоны сонголт хийгээгүй бол хамгийн их
 * хэмнэдэгийг нь өөрөө тавина (2026-09-29 шийдвэр). Санал ирсэн анхны удаад
 * л нэг удаа: сагснаас аль хэдийн купон авч ирсэн бол түүнийг хүндэтгэнэ,
 * хэрэглэгч хассан бол дахин тавихгүй.
 */
export function useCoupon(
  subtotal: number,
  {
    enabled = true,
    autoPickBest = false,
    cart = NO_LINES,
  }: {
    enabled?: boolean;
    autoPickBest?: boolean;
    /**
     * Захиалгад орох мөрүүд (0238): сервер дүнг үүгээр бодно, бүтэн сав
     * купонд хамрагдахгүй.
     */
    cart?: CouponCartLines;
  } = {},
) {
  const extras = cart.extras;
  const coupon = useCart((s) => s.coupon);
  // Мөрүүдийн массив render бүрт шинэ байж болох тул агуулгаар нь түлхүүрлэнэ.
  const cartKey = JSON.stringify(couponCartPayload(cart));
  /** Санал (`/available`)-ын хамт ирсэн хамрагдахгүй хувилбарууд. */
  const [offersExcluded, setOffersExcluded] = React.useState<string[]>([]);
  const setCoupon = useCart((s) => s.setCoupon);
  const [code, setCode] = React.useState("");
  const [message, setMessage] = React.useState<string | null>(null);
  const [applying, setApplying] = React.useState(false);
  const [offers, setOffers] = React.useState<AvailableCoupon[]>([]);
  /**
   * Санал болгох купонуудыг сервер хайж байгаа эсэх.
   *
   * Ингэхгүй бол купоныг × дарж хасахад «Купон код» input нэг хормын турш
   * гялсхийгээд, санал ирэхэд нь дарагдаж алга болдог — хоосон жагсаалт нь
   * «купон байхгүй» гэсэн үг биш, «хараахан ирээгүй» гэсэн үг.
   */
  const [offersLoading, setOffersLoading] = React.useState(false);
  /** Санал нэг ч удаа ирсэн эсэх — автомат сонголт үүнийг хүлээнэ. */
  const [offersReady, setOffersReady] = React.useState(false);
  /** Автоматаар тавьсан купоны код — «хамгийн их хэмнэлттэйг сонгов» гэж хэлнэ. */
  const [autoCode, setAutoCode] = React.useState<string | null>(null);
  const autoCodeRef = React.useRef<string | null>(null);
  const autoTried = React.useRef(false);
  /**
   * Автоматаар тавьсан купон дүн буурснаас унахад автомат сонголтыг дахин
   * сэргээнэ — шинэ дүнд таарах өөр купон байвал түүнийг тавина.
   */
  const [rearm, setRearm] = React.useState(0);

  const appliedCode = coupon?.code ?? null;

  /** Гараар бичсэн кодыг шалгаад хэрэглэнэ. */
  const apply = React.useCallback(
    async (raw?: unknown) => {
      // `onClick`-т шууд өгөгдвөл event ирдэг — зөвхөн мөрийг код гэж үзнэ.
      const value = (typeof raw === "string" ? raw : code).trim();
      if (!value) return;
      if (!isSupabaseConfigured) {
        setMessage(DEMO_MESSAGE);
        return;
      }
      setApplying(true);
      setMessage(null);
      try {
        const res = await fetch("/api/coupons/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: value,
            subtotal,
            cart: couponCartPayload(cart),
          }),
        });
        const data = await res.json();
        if (data.valid) {
          setCoupon({
            code: data.code ?? value.toUpperCase(),
            discount: data.discount,
            pct: data.pct ?? null,
            // Клиентийн хамрагдах дүн: серверийн үнэ зөрвөл `couponDiscount`
            // серверийн хасалтыг хадгална (дахин бодохгүй).
            base: couponBase(subtotal, extras, data.excludedVariantIds),
            excluded: data.excludedVariantIds ?? [],
          });
          setCode("");
          writeDismissed(false);
        } else {
          setCoupon(null);
          setMessage(data.message ?? "Купон хүчингүй байна.");
        }
      } catch {
        setMessage(NETWORK_MESSAGE);
      } finally {
        setApplying(false);
      }
    },
    [code, subtotal, cart, extras, setCoupon],
  );

  /** Санал болгосон купоныг сонгох — дүн нь серверээс шалгагдсан. */
  const pick = React.useCallback(
    (offer: AvailableCoupon) => {
      setCoupon({
        code: offer.code,
        discount: offer.discount,
        pct: offer.type === "percent" ? offer.value : null,
        base: couponBase(subtotal, extras, offersExcluded),
        excluded: offersExcluded,
      });
      setMessage(null);
      writeDismissed(false);
    },
    [setCoupon, subtotal, extras, offersExcluded],
  );

  const clear = React.useCallback(() => {
    setCoupon(null);
    setMessage(null);
    writeDismissed(true);
  }, [setCoupon]);

  // Боломжтой купонууд — дүн хөдлөх тутам дахин асууна (доод дүн дөнгөж
  // хүрсэн байж мэднэ). Купон хэрэглэсэн үед ч асууна: «Солих» нь бусдыг нь
  // харуулах ёстой.
  React.useEffect(() => {
    if (!enabled || subtotal <= 0 || !isSupabaseConfigured) {
      setOffers([]);
      setOffersExcluded([]);
      setOffersLoading(false);
      return;
    }
    let cancelled = false;
    setOffersLoading(true);
    fetch("/api/coupons/available", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subtotal, cart: JSON.parse(cartKey) }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        setOffers(data?.coupons ?? []);
        setOffersExcluded(data?.excludedVariantIds ?? []);
      })
      .catch(() => undefined)
      .finally(() => {
        if (cancelled) return;
        setOffersLoading(false);
        setOffersReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, subtotal, cartKey]);

  // Хамгийн их хэмнэлттэйг нэг удаа өөрөө тавина.
  React.useEffect(() => {
    // Хуучин дүнгийн санал дээр сонгохгүй — шинэ дүнгийнх ирэхийг хүлээнэ.
    if (!autoPickBest || !enabled || !offersReady || offersLoading) return;
    if (autoTried.current) return;
    autoTried.current = true;
    if (useCart.getState().coupon || readDismissed()) return;
    const best = bestOffer(offers);
    if (!best) return;
    setCoupon({
      code: best.code,
      discount: best.discount,
      pct: best.type === "percent" ? best.value : null,
      base: couponBase(subtotal, extras, offersExcluded),
      excluded: offersExcluded,
    });
    setAutoCode(best.code);
    autoCodeRef.current = best.code;
  }, [
    autoPickBest,
    enabled,
    offersReady,
    offersLoading,
    offers,
    offersExcluded,
    extras,
    rearm,
    setCoupon,
    subtotal,
  ]);

  // Хэрэглэсэн купоныг дүн өөрчлөгдөх тутам дахин шалгана: хөнгөлөлт хуучирсан
  // бол шинэчилж, хүчингүй болсон бол хаяна.
  React.useEffect(() => {
    if (!enabled || !appliedCode || subtotal <= 0 || !isSupabaseConfigured) {
      return;
    }
    let cancelled = false;
    fetch("/api/coupons/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: appliedCode,
        subtotal,
        cart: JSON.parse(cartKey),
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const current = useCart.getState().coupon;
        // Хооронд өөр купон тавьсан байвал хуучин хариуг хэрэглэхгүй.
        if (current?.code !== appliedCode) return;
        if (data.valid) {
          const pct: number | null = data.pct ?? null;
          const excluded: string[] = data.excludedVariantIds ?? [];
          // Клиентийн хамрагдах дүн — дээрх apply-тай ижил шалтгаан.
          const base = couponBase(subtotal, extras, excluded);
          // Хуучин (pct-гүй) хадгалсан купон ч «Купон (10%)» болно.
          if (
            data.discount !== current.discount ||
            pct !== (current.pct ?? null) ||
            current.base !== base ||
            (current.excluded ?? []).join() !== excluded.join()
          ) {
            setCoupon({
              ...current,
              discount: data.discount,
              pct,
              base,
              excluded,
            });
          }
          setMessage(null);
        } else {
          setCoupon(null);
          // Доод дүнгээс доош орсон нь алдаа биш: талбарын доорх «Дахин N₮
          // нэмбэл …» сануулга үүнийг аль хэдийн хэлдэг. Улаан мессеж нь
          // ялангуяа хуудас өөрөө тавьсан купонд «би юу буруу хийв» гэж
          // ойлгогддог байв. Хугацаа дууссан/ашиглагдсан мэтийг л хэлнэ.
          if (data.reason === "MIN_SUBTOTAL") {
            setMessage(null);
          } else {
            setMessage(
              data.message ?? "Купон энэ захиалгад хэрэглэх боломжгүй болсон.",
            );
          }
          if (autoCodeRef.current === appliedCode) {
            autoTried.current = false;
            setRearm((n) => n + 1);
          }
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // `extras`-ийг cartKey төлөөлнө — массивын шинэ хаягаар дахин асуухгүй.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, appliedCode, subtotal, cartKey, setCoupon]);

  /**
   * Checkout-ийн бүх мөр купонд хамрагдахгүй (зөвхөн бүтэн сав, 0238) —
   * «Шууд захиалах»-аар бүтэн сав авах үед г.м. Купоны хэсгийг нууж,
   * купоныг захиалгад явуулахгүй. Мөрийн `sealed` шинжийг зөвхөн туг
   * асаалттай үед итгэнэ; серверийн жагсаалт (санал, хадгалсан купон) нь
   * туг хаалттай үед үргэлж хоосон.
   */
  const sealedOn = useFeatureFlag("coupon_sealed_exclusion");
  const noEligibleLines =
    cart.items.length === 0 &&
    cart.collections.length === 0 &&
    extras.length > 0 &&
    extras.every(
      (e) =>
        (sealedOn && e.sealed === true) ||
        offersExcluded.includes(e.extraVariantId) ||
        (coupon?.excluded ?? []).includes(e.extraVariantId),
    );

  /** Купонд хамрагдах дүн — бүтэн савны мөрүүдгүй (0238). */
  const eligibleSubtotal = noEligibleLines
    ? 0
    : couponBase(subtotal, extras, coupon?.excluded);
  /** Хөнгөлөлт нь хамрагдах дүнгээс хэтрэхгүй (сервер ч мөн адил). */
  const discount =
    coupon && !noEligibleLines ? couponDiscount(coupon, eligibleSubtotal) : 0;

  return {
    coupon,
    discount,
    eligibleSubtotal,
    offers,
    offersLoading,
    /** Купонд хамрагдах мөр алга — checkout купоны хэсгийг нууна (0238). */
    noEligibleLines,
    /** Одоогийн купоныг хэрэглэгч биш, hook өөрөө сонгосон эсэх. */
    autoApplied: autoCode !== null && autoCode === appliedCode,
    code,
    setCode,
    apply,
    applying,
    message,
    pick,
    clear,
  };
}
