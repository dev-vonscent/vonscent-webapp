"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  BookmarkCheck,
  ChevronDown,
  Clock,
  QrCode,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/shared/loading-button";
import { formatPrice } from "@/lib/format";
import { trackPurchase } from "@/lib/analytics";
import {
  BANK_TRANSFER,
  PAYMENT_WINDOW_MINUTES,
  RESERVE_TIMEOUT_MINUTES,
  SUPPORT_HOURS,
  SUPPORT_PHONE,
} from "@/lib/constants";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { thumbFitClass } from "@/lib/packshot";
import { orderSummaryRows, type OrderSummaryRow } from "@/lib/orders/summary";
import {
  earliestDeliveryDay,
  formatDayLabel,
  projectedDeliveryDay,
} from "@/lib/time";
import { clearPendingOrder } from "@/features/checkout/pending-order";
import { TIER_COLOR, tierForSpend, tierProgress } from "@/features/tiers/lib";
import { TierGem } from "@/features/tiers/components/tier-gem";
import { requestAbandon, wasAbandoned } from "../abandon";
import type { PaymentView } from "../types";
import { BankApps } from "./bank-apps";
import { RewardsPanel } from "./rewards-panel";
import { PaidHeader } from "./paid-header";
import { GiftSendStatusCard } from "./gift-send-status";
import { CopyRow } from "./copy-row";

/**
 * The payment page.
 *
 * The order is **not** confirmed when this page opens — `place_order` leaves it
 * `pending` with an inventory hold, and only `mark_order_paid` moves it to
 * `confirmed`. So the page opens as "pay now", not as a receipt, and the whole
 * layout exists to get one thing done before the hold lapses.
 *
 * The hierarchy is deliberate: the bank apps are the single obvious action,
 * and everything else (QR, invoice id, order number) recedes. (The big amount
 * heading was dropped 2026-12-10 — the total lives in the recap, the deadline
 * in the countdown pill.) Its predecessor led with a big green tick and a card of key/value
 * rows, which read as a receipt for money nobody had sent yet.
 *
 * While a payment is outstanding the page offers no way out of it — no link to
 * the order list, no reassurance copy under the check button. Every one of
 * those is an invitation to leave a page whose only job is to get one thing
 * paid before the inventory hold lapses. The exits belong on the states that
 * are actually finished: paid, and cancelled.
 */

/**
 * Media query as state, correct on the very first client render.
 *
 * `useSyncExternalStore` (not `useState` + effect): the server snapshot is the
 * mobile answer, so the markup Next streams matches the CSS, and the desktop
 * correction lands before paint instead of a tick later.
 */
function useMediaQuery(query: string, serverValue: boolean): boolean {
  return React.useSyncExternalStore(
    React.useCallback(
      (onChange) => {
        const mq = window.matchMedia(query);
        mq.addEventListener("change", onChange);
        return () => mq.removeEventListener("change", onChange);
      },
      [query],
    ),
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

/** Cheap poll of `orders.payment_status` — what the QPay callback writes. */
const POLL_MS = 3_000;
/**
 * Every Nth poll asks QPay directly, so a lost callback still resolves.
 *
 * 5 (15 сек) байсныг 20 (60 сек) болгов. QPay-ийн баримт гүйлгээг байнга
 * шалгахыг зөвлөдөггүй, харин callback хүлээж аваад шалгахыг заадаг —
 * 15 секунд тутмын шалгалт нь нэг нээлттэй хуудсанд 20 минутын турш ~80
 * `payment/check` дуудлага үүсгэж байв.
 *
 * UX-д бараг нөлөөгүй: хэвийн урсгалд callback хэдхэн секундэд ирж,
 * 3 секундын хямд DB шалгалт түүнийг шууд барина. `verify` нь зөвхөн
 * callback АЛДАГДСАН үеийн аюулгүйн тор — тэр тохиолдолд ч аппаас буцаж
 * ирэхэд (`visibilitychange`) шууд нэг шалгалт явдаг, дээр нь «Төлбөр
 * шалгах» товч хэрэглэгчийн гарт байна.
 */
const VERIFY_EVERY = 20;
/**
 * Хуучин (`reserve_expires_at`-гүй) захиалгад poll хийх дээд хугацаа. Бусад
 * үед нөөцийн хугацаа дуустал (+1 минут) шалгана — хэрэглэгчид харуулах
 * эцсийн хугацааны дараах 5 минутад төлөгдсөн төлбөрийг ч барина.
 */
const POLL_TIMEOUT_MS = 20 * 60_000;

/** Хэрэглэгчид хэлэх эцсийн хугацаа нөөцийн хугацаанаас хэдэн мс өмнө. */
const DEADLINE_LEAD_MS =
  (RESERVE_TIMEOUT_MINUTES - PAYMENT_WINDOW_MINUTES) * 60_000;

/**
 * Секунд тутмын цаг — зөвхөн client дээр (SSR-д null), hydration зөрөхгүй.
 * `active` худал бол зогсоно.
 */
function useNow(active: boolean): number | null {
  const [now, setNow] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

/** «29:41» */
function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1_000));
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

export function PaymentPanel({
  view,
  token,
  storePhone = null,
}: {
  view: PaymentView;
  token: string;
  /** Админы тохиргооны дэлгүүрийн утас — тусламжийн мөрөнд. */
  storePhone?: string | null;
}) {
  const [paid, setPaid] = React.useState(view.paid);
  /**
   * Хуудас нээлттэй байхад захиалга цуцлагдаж болно (админ, эсвэл хэрэглэгч
   * өөр таб дээр). Тийм үед poller-ийг зогсоож, цуцлагдсаныг шууд харуулна —
   * `mark_order_paid` тэр захиалгыг хэзээ ч төлөгдсөн болгохгүй.
   */
  const [cancelled, setCancelled] = React.useState(view.cancelled);
  /**
   * Цуцлагдсан захиалга «Дараа захиалах»-д хадгалагдсан хэвээр эсэх —
   * серверээс (view, status, abandon хариу), хэзээ ч таамгаар биш.
   */
  const [saved, setSaved] = React.useState(view.savedForLater);
  /**
   * Энэ табд захиалгыг аль хэдийн орхисон (`markAbandoned`) бол хуудас
   * хуучин `view`-тэй дахин mount болсон байна — бодит төлвийг уншиж дуустал
   * QR, банкны апп, «Хадгалах»/mock товчийг харуулахгүй.
   */
  const [verifying, setVerifying] = React.useState(false);
  /**
   * Хүргэх өдөр нь төлбөр төлөгдсөн мөчид ахьж болно (migration 0069: 09:00-аас
   * хойш төлсөн бол тэр өдөр хүргэх боломж аль хэдийн өнгөрсөн). Хуудас
   * нээгдэхэд уншсан өдөр нь тийм тохиолдолд хуучирдаг тул төлөгдсөн гэсэн
   * хариунаас шинэ өдрийг авна.
   */
  const [deliverOn, setDeliverOn] = React.useState(view.deliverOn);
  const [checking, setChecking] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const router = useRouter();

  const isQpay = view.paymentMethod === "qpay";
  const waiting = !paid && !cancelled;
  /**
   * Төлөх эцсийн хугацаа. Өмнө нь 20 минутын дараа «Автомат шалгалт
   * зогслоо» гэж гардаг байсан нь хугацаа дууссан ч төлж болох юм шиг
   * уншигддаг байв (клиент, 2026-12-10). Одоо хугацааг тоолуураар хэлж,
   * дуусмагц QR-ийг нууна.
   */
  const reserveEnd = view.expiresAt ? Date.parse(view.expiresAt) : null;
  const deadline = reserveEnd != null ? reserveEnd - DEADLINE_LEAD_MS : null;
  const now = useNow(waiting && deadline != null);
  const expired = deadline != null && now != null && now >= deadline;
  /** Set only when the invoice asks for less than the order is worth. */
  const testAmount =
    view.invoice && view.invoice.amount < view.total
      ? view.invoice.amount
      : null;

  const check = React.useCallback(
    async (verify: boolean) => {
      const res = await fetch(
        `/api/payments/status?token=${encodeURIComponent(token)}` +
          (verify ? "&verify=1" : ""),
      );
      if (!res.ok) return false;
      const data = (await res.json()) as {
        paid?: boolean;
        cancelled?: boolean;
        saved?: boolean;
        deliverOn?: string | null;
      };
      if (data?.paid) {
        if (data.deliverOn) setDeliverOn(data.deliverOn);
        setPaid(true);
      }
      if (data?.cancelled) {
        setSaved(Boolean(data.saved));
        setCancelled(true);
      }
      // Аль аль нь poller-ийн төгсгөл: цааш хүлээх зүйл алга.
      return Boolean(data?.paid) || Boolean(data?.cancelled);
    },
    [token],
  );

  // Background polling, only while a QPay payment is genuinely outstanding. A
  // bank transfer is confirmed by a human, so polling it would be pure noise.
  //
  // Нуугдсан таб дээр ажиллахгүй. Энэ хуудсыг орхисон хүн (банкны апп руу
  // үсэрсэн, өөр таб нээсэн) 20 минутын турш 3 секунд тутам хүсэлт явуулж,
  // тав дахь бүрд нь QPay рүү хүрч байв — нэг орхигдсон хуудас ≈ 400 хүсэлт.
  // Харагдахаа болиход зогсоож, эргэж ирэхэд нэг удаа шалгаад үргэлжлүүлнэ:
  // таб идэвхгүй байх зуур төлөгдсөн бол хариу нь шууд тэнд байна.
  React.useEffect(() => {
    if (!isQpay || !waiting || view.mock) return;
    const stopAt = (reserveEnd ?? Date.now() + POLL_TIMEOUT_MS) + 60_000;
    let ticks = 0;
    let timer: number | undefined;

    const expired = () => Date.now() > stopAt;

    const stop = () => {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
    };

    // Нөөцийн хугацаа дууссан — сервер захиалгыг аль хэдийн шийдсэн
    // (`release_expired_reserves`). Хэрэглэгчид «хугацаа дууссан» дэлгэц
    // эцсийн хугацаанаас хойш аль хэдийн харагдаж байгаа.
    const halt = stop;

    const start = () => {
      if (timer !== undefined || expired()) return;
      timer = window.setInterval(async () => {
        if (expired()) return halt();
        ticks += 1;
        try {
          if (await check(ticks % VERIFY_EVERY === 0)) stop();
        } catch {
          // transient — keep polling
        }
      }, POLL_MS);
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") return stop();
      if (expired()) return halt();
      // Буцаж ирэхэд interval-ийн дараагийн тэмдэглэгээг хүлээлгүй шалгана —
      // хамгийн магадлалтай нь апп руу очоод төлчихөөд буцаж ирсэн байх.
      check(true)
        .then((done) => (done ? stop() : start()))
        .catch(start);
    };

    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isQpay, waiting, view.mock, check, reserveEnd]);

  // Back/forward-аар хуучин төлбөрийн хуудас сэргэх хоёр зам:
  //  1. Next-ийн router cache (client-side `router.push`-ын дараах Safari
  //     back-swipe) — компонент хуучин `view`-тэй ДАХИН MOUNT болно. Энэ
  //     табд захиалгыг орхисон тэмдэг байвал зурахаас өмнө (layout effect)
  //     төлөв шалгах горимд орж, серверээс уншина.
  //  2. Браузерын bfcache (`pageshow.persisted`) — компонент mount хэвээр,
  //     state нь хуучин. Тэр үед ч нэг удаа уншина.
  // Хоёулаа хямд DB уншилт (`verify`-гүй) — QPay руу хүрэхгүй.
  const initiallyWaiting = !view.paid && !view.cancelled;
  React.useLayoutEffect(() => {
    if (!initiallyWaiting || !wasAbandoned(token)) return;
    let alive = true;
    setVerifying(true);
    check(false)
      .catch(() => false)
      .finally(() => {
        if (alive) setVerifying(false);
      });
    return () => {
      alive = false;
    };
  }, [initiallyWaiting, token, check]);

  React.useEffect(() => {
    if (!initiallyWaiting) return;
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) void check(false).catch(() => {});
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [initiallyWaiting, check]);

  // Хуудас дээр байх зуур төлөгдвөл серверийн view хуучирсан (хүрдний эрх
  // төлөгдөхөд л олгогдоно) — төлсний дараах дэлгэцэд шинийг нь авна.
  const viewPaid = view.paid;
  React.useEffect(() => {
    if (paid && !viewPaid) router.refresh();
  }, [paid, viewPaid, router]);

  // Төлөгдсөн / цуцлагдсан захиалгыг checkout дээр дахин сэргээхгүй
  // (pending-order.ts) — буцсан хүн хоосон, цэвэр checkout олно.
  React.useEffect(() => {
    if (paid || cancelled) clearPendingOrder(token);
  }, [paid, cancelled, token]);

  // Purchase analytics fire on confirmed payment only. An unpaid invoice on
  // this page is an abandoned checkout, not a purchase.
  React.useEffect(() => {
    if (!paid) return;
    const key = `vonscent-purchase-${view.orderNo}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // storage blocked — fire anyway; a duplicate event beats none
    }
    // Бэлгийн карт — бараа биш: нэг «gift_card» зүйл, CAPI-тэй ижил.
    if (view.giftCard) {
      trackPurchase(
        view.orderNo,
        [
          {
            id: "gift_card",
            name: "Бэлгийн карт",
            price: view.total,
            quantity: 1,
          },
        ],
        view.total,
        { giftCard: true },
      );
      return;
    }
    // Бэлгийн дээж (0₮) худалдан авалт биш. Устсан барааны мөр id-гүй.
    trackPurchase(
      view.orderNo,
      view.lines.flatMap((l) =>
        !l.isSample && l.productId
          ? [
              {
                id: l.productId,
                name: `${l.name} ${l.ml}ml`,
                brand: l.brand,
                price: Math.round(l.lineTotal / Math.max(l.qty, 1)),
                quantity: l.qty,
              },
            ]
          : [],
      ),
      view.total,
    );
  }, [paid, view.orderNo, view.total, view.lines, view.giftCard]);

  /**
   * Invoice үүсээгүй үед сэргээх зам. Серверийг дахин ажиллуулна —
   * `getPaymentByToken` нь `ensureInvoice`-ыг дахин дуудна. Төлбөрийн төлөв
   * асуух нь энд юу ч өгөхгүй: асуух invoice байхгүй.
   */
  function onRetryInvoice() {
    router.refresh();
  }

  async function onManualCheck() {
    setChecking(true);
    setError(null);
    try {
      if (!(await check(true))) {
        setError(
          "Төлбөр хараахан бүртгэгдээгүй байна. Төлсөн бол хэдэн секундын дараа дахин шалгана уу.",
        );
      }
    } catch {
      setError("Шалгах үед алдаа гарлаа. Дахин оролдоно уу.");
    } finally {
      setChecking(false);
    }
  }

  async function onMockConfirm() {
    setChecking(true);
    setError(null);
    try {
      const res = await fetch("/api/payments/qpay/mock/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!res.ok) {
        // Захиалга энэ хооронд цуцлагдсан/хадгалагдсан (409) бол бодит
        // төлвийг уншиж тэр дэлгэц рүү шилжинэ — «бүтсэнгүй» гэж үлдэхгүй.
        const resolved =
          res.status === 409 && (await check(false).catch(() => false));
        if (!resolved) setError("Симуляц бүтсэнгүй.");
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        deliverOn?: string | null;
      } | null;
      if (data?.deliverOn) setDeliverOn(data.deliverOn);
      setPaid(true);
    } finally {
      setChecking(false);
    }
  }

  /**
   * «Дараа захиалах» / «Устгах» — төлөгдөөгүй захиалгыг цуцалж нөөцийг
   * суллана (`/api/payments/abandon`, 0124). Сервер цуцлахаасаа өмнө QPay-ээс
   * асуудаг тул энэ хооронд төлөгдсөн бол `paid` буцаж, хуудас төлөгдсөн
   * төлөвт орно.
   */
  async function abandon(saveForLater: boolean) {
    setError(null);
    const result = await requestAbandon(token, saveForLater);
    if (!result.ok) {
      if (result.paid) setPaid(true);
      // Аль хэдийн хадгалсан/цуцалсан — давхар хадгалалт үүсгэхгүй, бодит
      // төлвийг (хадгалсан эсвэл цуцлагдсан) харуулна.
      else if (result.cancelled) {
        setSaved(result.saved);
        setCancelled(true);
      } else setError(result.message);
      return;
    }
    clearPendingOrder(token);
    if (saveForLater) {
      toast(
        "«Миний захиалга» хэсгээс ганц товшилтоор дахин захиалах боломжтой.",
        "Төлөгдөөгүй захиалгаа «Дараа захиалах»-д хадгаллаа",
      );
      router.push("/account/orders?tab=saved");
    } else {
      toast("Захиалга устгагдлаа.");
      router.push("/catalog");
    }
  }

  if (verifying) return <VerifyingState />;
  if (cancelled && saved) return <SavedForLaterState />;
  if (cancelled) return <CancelledState token={token} />;
  if (paid && view.giftCard)
    return <GiftCardPaidState view={view} giftCard={view.giftCard} />;
  if (paid)
    return <PaidState view={view} deliverOn={deliverOn} token={token} />;
  if (expired) return <ExpiredState canSaveForLater={view.canSaveForLater} />;

  // Хуудасны орох хөдөлгөөнийг `(shop)/template.tsx` аль хэдийн өгдөг
  // (`MotionConfig` + fade-up, route бүр дээр). Энд давтах нь ижил fade-up
  // хоёр удаа давхарлаж, дүн нь хоёр үе шаттай гарч ирдэг болгож байв.
  return (
    <div
      className={cn(
        "mx-auto px-4 pt-4 pb-10 md:py-16",
        // One narrow column on a phone; two on a desktop, where a 512px
        // column in the middle of a 1440px window reads as a phone screen
        // someone forgot to lay out. The left rail carries what is being
        // paid, the right one how to pay it.
        // `md` дээр багана хоорондын зай нарийн: 768px дээр 56px зай нь зүүн
        // баганыг 260px болгож хумьдаг бөгөөд хамгийн том бодит дүн (48px
        // дээр 263px) тэндээс 3px халина. 32px зайтай бол 284px — багтана.
        // `lg` дээр газар хангалттай тул уужим зай эргэж ирнэ.
        "max-w-lg md:grid md:max-w-4xl md:grid-cols-[minmax(0,1fr)_420px] md:items-start md:gap-x-8 lg:gap-x-14",
      )}
    >
      {/*
        Утсан дээр дараалал: дүн → төлөх арга (апп / QR / шалгах товч) →
        дараа нь захиалгын дэлгэрэнгүй. Өмнө нь захиалгын бүтэн карт
        дундуур нь ортол банкны апп, QR, «Төлбөр шалгах» гурвуулаа нэг
        дэлгэцийн доор үлддэг байв — энэ хуудасны цорын ганц ажил бол
        төлүүлэх. Десктоп дээр хоёр багана хэвээр: зүүн нь юуны төлөө,
        баруун нь яаж.
      */}
      <div className="md:col-start-1 md:row-start-1">
        <div className="flex justify-center md:justify-start">
          <StatusPill
            remaining={deadline != null && now != null ? deadline - now : null}
          />
        </div>

        {/* Том дүн (клиент, 2026-12-10: «хэрэг байна уу?») хасагдсан — дүн нь
            захиалгын тоймын «Нийт төлөх дүн» мөрөнд, хугацаа нь дээрх
            тоолуурт. Гарчиг нь дэлгэц уншигчид үлдэнэ. */}
        <h1 className="sr-only">Төлбөр төлөх — {formatPrice(view.total)}</h1>

        {/*
          A staff test order under QPAY_TEST_AMOUNT collects a token sum
          instead of the total. Saying so loudly is the point: an invoice
          that quietly asks for 10₮ is exactly the bug this feature would be
          if it ever reached a customer.
        */}
        {testAmount != null && (
          <p className="bg-destructive/10 text-destructive mt-4 rounded-xl px-3 py-2 text-center text-xs md:text-left">
            Тест горим — QR нь {formatPrice(testAmount)} нэхнэ, бүтэн дүнг биш.
          </p>
        )}
      </div>

      {/*
          No card on a phone. A bordered panel inset in a 4-unit gutter wastes
          the width the app grid needs and boxes in content that already fills
          the screen; the card earns its keep only once the viewport is wider
          than the content (md+).
        */}
      <div className="md:bg-card mt-6 md:sticky md:top-24 md:col-start-2 md:row-span-2 md:row-start-1 md:mt-0 md:overflow-hidden md:rounded-2xl">
        {isQpay ? (
          <QpaySection
            view={view}
            checking={checking}
            error={error}
            onManualCheck={onManualCheck}
            onRetryInvoice={onRetryInvoice}
            onMockConfirm={onMockConfirm}
          />
        ) : (
          <BankTransfer orderNo={view.orderNo} />
        )}
        {view.canSaveForLater && <AbandonActions onAbandon={abandon} />}
      </div>

      <div className="md:col-start-1 md:row-start-2">
        <OrderRecap view={view} />
        <HelpLine phone={storePhone} />
      </div>
    </div>
  );
}

/**
 * Юуны төлөө төлж байгаа нь — зүүн талын мөр.
 *
 * Хуудас нээгдэхэд «22,790₮» гэсэн тоо ба QR л байсан: төлбөрийн линк нь
 * бусдад дамжиж болдог, дамжуулж авсан хүн юуны төлөө хэдийг төлж байгаагаа
 * харах ёстой. Хаяг, холбоо барих мэдээллийг зориуд оруулаагүй (api.ts).
 */
function OrderRecap({ view }: { view: PaymentView }) {
  // Утсан дээр хумигдсан эхэлнэ: төлбөрийн хуудасны нэг ажил бол төлүүлэх,
  // харин «би юуны төлөө төлж байна» гэдэг нь нэг товшилтын зайд байх ёстой
  // (линк дамжуулж авсан хүнд ялангуяа). Десктоп дээр газар хангалттай тул
  // үргэлж дэлгэгдсэн.
  // Бэлгийн карт ганц мөр — нээлттэй эхэлнэ: QR-ийн дээр юуны (загвар,
  // хүлээн авагч) төлбөр болох нь шууд харагдана.
  const [open, setOpen] = React.useState(() => Boolean(view.giftCard));
  /**
   * Десктоп дээр энэ толгой нь нугалдаггүй — өмнө нь `md:pointer-events-none`
   * -оор дарагдсан ч `<button aria-expanded="false">` хэвээр DOM-д үлдэж,
   * дэлгэц уншигчид «дэлгэгдээгүй» гэж хэлсээр байсан. Бодит байдал дээр
   * агуулга нь тэнд бүрэн харагдаж байгаа. Тиймээс тэнд товч БИШ — энгийн
   * толгой мөр болно: захиалгын дугаар DOM-д яг нэг л удаа үлдэнэ.
   */
  const collapsible = !useMediaQuery("(min-width: 768px)", false);
  const count = view.lines.reduce((n, l) => n + l.qty, 0);
  if (view.entries.length === 0) return null;
  const Head = collapsible ? "button" : "div";
  return (
    <div className="bg-card mt-6 rounded-2xl p-4 md:p-5">
      <Head
        {...(collapsible
          ? {
              type: "button" as const,
              onClick: () => setOpen((v) => !v),
              "aria-expanded": open,
              "aria-controls": "order-recap-body",
            }
          : {})}
        className="flex w-full items-center gap-3 text-left"
      >
        {/* Нэг толгой мөр, хоёр биш: тусад нь десктоп/мобайл хувилбар бичвэл
            захиалгын дугаар DOM-д хоёр удаа орж, дэлгэц уншигчид ч, тестэд ч
            давхардал болно. */}
        <span className="shrink-0 text-sm font-medium">Захиалгын дугаар</span>
        <span className="text-muted-foreground ml-auto shrink-0 text-xs tabular-nums md:hidden">
          {count} бараа
        </span>
        <span className="text-muted-foreground shrink-0 font-mono text-xs md:ml-auto">
          {view.orderNo}
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            "text-muted-foreground size-4 shrink-0 transition-transform md:hidden",
            open && "rotate-180",
          )}
        />
      </Head>

      <div
        id="order-recap-body"
        className={cn("md:block", open ? "block" : "hidden")}
      >
        {/* `divide-y` нь `border-color`-оор зурдаг тул энэ системд огт
            харагдахгүй (globals.css → бүх border тунгалаг). Мөр хоорондын
            зай нь өөрөө хангалттай тусгаарлагч; жинхэнэ зураас хэрэгтэй
            ганц газар бол тооцооны блокийн дээд тал — тэнд `gold-rule`. */}
        {/* «Миний захиалга»-тай ижил дараалал ба бүлэглэлт (`buildOrderLines`):
            дан (ml ↑) → нэмэлт → багц → бэлэг. Мөрийн дүн нь үндсэн үнэ —
            хямдрал доорх тооцоонд тусдаа мөр (нийлбэр = «Нийт үндсэн үнэ»). */}
        <ul className="mt-3">
          {view.entries.map((entry) => {
            const bundle = entry.kind === "bundle";
            const image = bundle ? entry.image : entry.line.image;
            const qty = bundle ? entry.qty : entry.line.qty;
            const gift = bundle ? entry.isGift : entry.line.isGift;
            const total = bundle ? entry.baseTotal : entry.line.baseTotal;
            const name = bundle ? entry.title : entry.line.name;
            return (
              <li
                key={entry.key}
                className={cn(
                  "flex gap-3 py-2.5",
                  bundle ? "items-start" : "items-center",
                )}
              >
                <div className="relative size-11 shrink-0">
                  <div className="bg-muted relative size-full overflow-hidden rounded-lg">
                    {image && (
                      <Image
                        src={image}
                        alt={name}
                        fill
                        sizes="44px"
                        className={thumbFitClass(image)}
                      />
                    )}
                  </div>
                  {qty > 1 && (
                    <span className="bg-foreground text-background absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full text-[11px] font-semibold">
                      {qty}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm/tight font-medium">{name}</p>
                  <p className="text-muted-foreground truncate text-xs">
                    {bundle
                      ? `${entry.ml}ml × ${entry.qty}`
                      : view.giftCard
                        ? [
                            entry.line.variantLabel || null,
                            `Хүлээн авагч: ${view.giftCard.recipientName}`,
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        : [
                            // Нэмэлт барааны `brand` нь ангиллын нэр (0146).
                            entry.line.brand,
                            entry.line.isExtra
                              ? entry.line.variantLabel || null
                              : entry.line.ml != null
                                ? `${entry.line.ml}ml`
                                : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                  </p>
                  {bundle && (
                    <ul className="text-muted-foreground mt-1 space-y-0.5 text-xs">
                      {entry.members.map((m, i) => (
                        <li key={`${m.brand}-${m.name}-${i}`}>
                          • {m.brand} — {m.name}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {gift ? (
                  <Badge variant="secondary" className="shrink-0">
                    Бэлэг
                  </Badge>
                ) : (
                  <span className="text-sm font-medium tabular-nums">
                    {formatPrice(total)}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {/* Захиалах мөчид ороогүй бэлэг (0149) — сангаас, reload хийсэн ч. */}
        {view.omittedGifts.length > 0 && (
          <ul className="bg-secondary mt-2 space-y-1 rounded-xl px-3 py-2.5 text-xs">
            {view.omittedGifts.map((g, i) => (
              <li key={`${g.name}-${i}`}>
                {g.name} —{" "}
                {g.reason === "threshold"
                  ? "Захиалгын дүн өөрчлөгдсөн тул бэлгийн дээж ороогүй."
                  : "Бэлгийн дээж дууссан тул энэ удаа ороогүй."}
              </li>
            ))}
          </ul>
        )}

        {/*
        Тоог тайлбарлах бүтэц — «яагаад 22,790₮ болов?» гэсэн асуулт хуудсан
        дээрээ хариулттай байх ёстой.

        Дараалал нь мөнгө хэрхэн хөдөлсний дараалал: барааны дүн → түүнээс
        ХАСАГДАХ нь (купон, оноо) → эцэст нь НЭМЭГДЭХ хүргэлт → төлөх дүн.
        Урьд нь хүргэлт нь хөнгөлөлтүүдийн ӨМНӨ сууж, нийт дүнгийн мөр огт
        байхгүй байсан тул баганыг нэмж хасаад дээрх том тоог гаргах гэхээр
        таардаггүй байв.
      */}
        <div className="gold-rule mt-3" />
        <div className="mt-3 space-y-1.5 text-xs">
          {orderSummaryRows(view)
            // Бэлгийн карт хүргэлтгүй (0179) — «Хүргэлт: Үнэгүй» төөрөгдүүлнэ.
            .filter((row) => !(view.giftCard && row.label === "Хүргэлт"))
            .map((row) => (
              <RecapRow key={row.label} {...row} />
            ))}
          {/* Тооцооны эцсийн мөр. Хэмжээний алхам нь checkout-ийн тоймтой нэг
              хэмжээст: жагсаалтын мөр → дүн нь ~1.7 дахин том, шошго нь дүнгээс
              нэг зэрэг жижиг. Урьд нь 12px мөрийн дараа 14px байсан тул «бага
              зэрэг тод мөр» шиг уншигдаж, зураас нь ч (foreground 12%) үүнийг
              үүрэх чадалгүй байв. Тусгаарлагч нь одоо зай ба хэмжээ — зураас
              бол зөвхөн чимэг. */}
          <div className="gold-rule mt-3.5" />
          <div className="mt-3.5 flex items-baseline justify-between gap-3">
            <span className="text-sm font-medium">Нийт төлөх дүн</span>
            <span className="text-xl font-semibold tabular-nums">
              {formatPrice(view.total)}
            </span>
          </div>
        </div>

        {/* Төлбөр хоцорсон бол сонгосон өдөр аль хэдийн өнгөрсөн байж мэднэ —
          `mark_order_paid` (0069) төлөх мөчид өдрийг ахиулна. Тиймээс энд
          хадгалсан өдрийг биш, одоо төлөхөд хүргэгдэх өдрийг харуулна. */}
        {view.giftCard ? (
          <p className="text-muted-foreground mt-3 text-xs">
            Төлбөр орсон даруйд бэлгийн карт идэвхжинэ — хүргэлтгүй.
          </p>
        ) : (
          <p className="text-muted-foreground mt-3 text-xs">
            Хүргэгдэх өдөр:{" "}
            <strong className="text-foreground font-medium">
              {formatDayLabel(
                projectedDeliveryDay(view.deliverOn),
              ).toLocaleLowerCase("mn")}
            </strong>
          </p>
        )}
      </div>
    </div>
  );
}

function RecapRow({ label, value, credit, strong }: OrderSummaryRow) {
  return (
    <div className="flex justify-between gap-3">
      <span
        className={cn(strong ? "text-foreground" : "text-muted-foreground")}
      >
        {label}
      </span>
      <span
        className={cn("tabular-nums", credit ? "text-success" : "font-medium")}
      >
        {value}
      </span>
    </div>
  );
}

/**
 * Live "waiting" affordance — a soft pulse, not a spinner racing the clock.
 * Үлдсэн хугацааг тоолуураар хэлнэ (хуучин захиалгад байхгүй).
 */
function StatusPill({ remaining }: { remaining: number | null }) {
  return (
    <div className="flex justify-center">
      <span className="bg-card text-muted-foreground inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium">
        <span className="relative flex size-1.5">
          <span className="bg-gold-strong absolute inline-flex size-full animate-ping rounded-full opacity-60" />
          <span className="bg-gold-strong relative inline-flex size-1.5 rounded-full" />
        </span>
        Төлбөр хүлээгдэж байна
        {remaining != null && (
          <>
            <span aria-hidden>·</span>
            <span
              className="text-foreground tabular-nums"
              aria-label={`${formatCountdown(remaining)} үлдсэн`}
            >
              {formatCountdown(remaining)}
            </span>
          </>
        )}
      </span>
    </div>
  );
}

/**
 * Холбоо барих зам. Төлбөрийн хуудас нь урсгалын хамгийн түгшүүртэй дэлгэц
 * атлаа өмнө нь хүнтэй холбогдох ямар ч гарцгүй байв — QPay унасан, эсвэл
 * автомат шалгалт зогссон мөчид анхны худалдан авагч энэ дэлгүүр бодит эсэхийг
 * шийддэг.
 */
function ContactLine() {
  return (
    <p className="text-muted-foreground text-center text-xs">
      Асуудал гарвал{" "}
      <Link href="/contact" className="hover:text-foreground underline">
        бидэнтэй холбогдоно уу
      </Link>
      .
    </p>
  );
}

/**
 * Тодорхойгүй зүйл гарвал хэнээс асуух вэ (клиент, 2026-10). «Түгээмэл
 * асуулт» нь шинэ табд нээгдэнэ — уншаад энэ хуудас руугаа буцаж төлбөрөө
 * үргэлжлүүлэх ёстой, QR, invoice нь эндээ үлдэнэ.
 */
function HelpLine({ phone }: { phone: string | null }) {
  const tel = phone ?? SUPPORT_PHONE;
  return (
    <p className="text-muted-foreground mt-4 px-1 text-xs text-pretty">
      Захиалгатай холбоотой тодорхойгүй зүйл гарвал{" "}
      <a
        href={`tel:${tel.replace(/\s+/g, "")}`}
        className="text-foreground font-semibold underline underline-offset-2"
      >
        {tel}
      </a>{" "}
      дугаараас лавлана уу.{" "}
      <strong className="text-foreground font-semibold">
        ({SUPPORT_HOURS} цаг)
      </strong>{" "}
      <a
        href="/faq"
        target="_blank"
        rel="noopener"
        className="text-foreground font-semibold underline underline-offset-2"
      >
        Түгээмэл асуулт
      </a>
    </p>
  );
}

/**
 * Төлөхгүй бол гарах зам (клиент, 2026-10). Өмнө нь энэ хуудас зориуд
 * гарцгүй байсан — гэвч гарцгүй үед хэрэглэгч зүгээр л хаядаг бөгөөд
 * захиалга 30 минут нөөцөө барьсаар үлддэг байв.
 *
 * «Устгах» товч хасагдсан (клиент, 2026-12-10) — ганц урт «Дараа
 * захиалахаар хадгалах». Зочинд (хадгалах газаргүй) товч огт гарахгүй:
 * захиалга нь хугацаа дуусахад өөрөө цуцлагдана.
 */
function AbandonActions({
  onAbandon,
}: {
  onAbandon: (saveForLater: boolean) => Promise<void>;
}) {
  const [saving, setSaving] = React.useState(false);
  return (
    <div className="pb-5 md:px-5">
      <LoadingButton
        variant="secondary"
        className="w-full"
        loading={saving}
        onClick={async () => {
          setSaving(true);
          try {
            await onAbandon(true);
          } finally {
            setSaving(false);
          }
        }}
      >
        Дараа захиалахаар хадгалах
      </LoadingButton>
    </div>
  );
}

/**
 * Төлөх хугацаа дууссан. QR, апп нуугдана — хугацааны дараа төлсөн мөнгө
 * цуцлагдсан захиалга дээр очих эрсдэлтэй. Сервер нөөцийн хугацаа
 * (`reserve_expires_at`) дуусахад захиалгыг хадгалах/цуцлах тул энд ирээдүй
 * цагаар хэлнэ; хооронд нь төлбөр орвол poller төлөгдсөн дэлгэц рүү шилжүүлнэ.
 */
function ExpiredState({ canSaveForLater }: { canSaveForLater: boolean }) {
  return (
    <div className="mx-auto max-w-lg px-4 pt-6 pb-10 text-center md:pt-10 md:pb-16">
      <span className="bg-secondary text-muted-foreground mx-auto flex size-16 items-center justify-center rounded-full">
        <Clock className="size-8" strokeWidth={2} />
      </span>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">
        Төлбөрийн хугацаа дууссан
      </h1>
      <p className="text-muted-foreground mt-2 text-pretty">
        {canSaveForLater
          ? "Захиалга тань «Дараа захиалах» хэсэгт хадгалагдана. «Миний захиалга» хэсгээс ганц товшилтоор дахин захиалах боломжтой."
          : "Захиалга автоматаар цуцлагдана. Дахин захиалахыг хүсвэл сагснаасаа эхлүүлнэ үү."}
      </p>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        {canSaveForLater && (
          <Button asChild variant="secondary">
            <Link href="/account/orders?tab=saved">Миний захиалга</Link>
          </Button>
        )}
        <Button asChild>
          <Link href="/catalog">Дэлгүүр үзэх</Link>
        </Button>
      </div>
    </div>
  );
}

function QpaySection({
  view,
  checking,
  error,
  onManualCheck,
  onRetryInvoice,
  onMockConfirm,
}: {
  view: PaymentView;
  checking: boolean;
  error: string | null;
  onManualCheck: () => void;
  /** Invoice огт үүсээгүй үед хуудсыг дахин ачаалж `ensureInvoice`-ыг давтана. */
  onRetryInvoice: () => void;
  onMockConfirm: () => void;
}) {
  const invoice = view.invoice;
  // Desktop opens on the QR (no app on the machine); a phone opens on the apps
  // and keeps the QR one tap away, since it cannot scan its own screen.
  const [qrOpen, setQrOpen] = React.useState(false);

  if (!invoice) {
    // «Дахин оролдох» нь ӨМНӨ нь `onManualCheck`-ыг дууддаг байсан — тэр нь
    // төлбөрийн төлөв асуудаг, invoice үүсгэдэггүй. Invoice байхгүй үед
    // төлөв асуух нь утгагүй: хэрэгтэй зүйл нь серверийг дахин ажиллуулж
    // `ensureInvoice`-ыг давтуулах явдал.
    return (
      <div className="space-y-3 py-5 md:p-5">
        <p className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm">
          QPay-тэй холбогдож чадсангүй. Захиалга тань нөөцлөгдсөн хэвээр байгаа
          — дахин оролдоно уу.
        </p>
        <Button className="w-full" size="lg" onClick={onRetryInvoice}>
          <RefreshCw className="size-4" /> Дахин оролдох
        </Button>
        <ContactLine />
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      {/*
        Банкны аппын сүлжээ зөвхөн хүрэлцэхүйц төхөөрөмж дээр (`pointer-coarse`
        — утас, таблет). Web дээр `khanbank://` линк нээх апп байхгүй тул
        дарахад «хаяг буруу» гэсэн мухардал болдог: тэнд QR л жинхэнэ арга,
        иймд апп бүрэн харагдахгүй. Breakpoint биш pointer-оор шалгаж байгаа
        нь ноутбукийн хагас өргөн цонх ч апп нээж чадахгүйтэй адил.
      */}
      <div data-touch-only className="hidden pointer-coarse:block">
        {/* The group headings ("Банк", "Цахим хэтэвч") already say what this
            is, so it carries no heading of its own. */}
        <div className="pb-6 md:p-5">
          <BankApps links={invoice.deeplinks} mock={view.mock} />
        </div>
        {/* `Separator` нь `bg-border` — энэ системд тунгалаг. Гурван
            хэсэг (апп / QR / шалгах товч) хоорондоо огт тусгаарлагдахгүй
            нэг урсгал болж байв. `gold-rule` нь `foreground`-оос 12%-иар
            хольсон жинхэнэ зураас. */}
        <div className="gold-rule" />
      </div>

      <div className="py-5 md:p-5">
        <button
          type="button"
          onClick={() => setQrOpen((v) => !v)}
          aria-expanded={qrOpen}
          // Апп нээж чадах төхөөрөмж дээр л QR-г нугалж хийнэ; web дээр QR
          // нь цорын ганц арга тул хумихгүй. `md:hidden` байсан нь хүрэлцэхүйц
          // таблет (pointer-coarse ба ≥768px) дээр товчийг гаргачихаад,
          // агуулгыг нь доорх `md:block`-оор хүчээр дэлгэсэн хэвээр үлдээж,
          // `aria-expanded` худал ярьдаг болгож байв.
          className="hidden w-full items-center gap-2 py-1 text-sm font-medium pointer-coarse:flex"
        >
          <QrCode className="text-muted-foreground size-4" />
          QR кодоор төлөх
          <ChevronDown
            className={cn(
              "text-muted-foreground ml-auto size-4 transition-transform",
              qrOpen && "rotate-180",
            )}
          />
        </button>

        {/* Товчтой ижил нөхцөлөөр — `md:flex` байхад хүрэлцэхүйц таблет дээр
            энэ гарчиг ба нугалах товч хоёулаа зэрэг гардаг байв. */}
        <div className="hidden items-center gap-2 pointer-fine:flex">
          <QrCode className="text-gold-strong size-4" />
          <p className="text-sm font-medium">Банкны аппаараа QR уншуулна уу</p>
        </div>

        {/* Товчны харагдах нөхцөлийн яг эсрэг тал: хуруугаар ажиллаж буй
            төхөөрөмж дээр л нугалагдана, бусад дээр үргэлж задархай. */}
        <div className={cn("pointer-fine:block", qrOpen ? "block" : "hidden")}>
          {invoice.qrImage && (
            <div className="mt-4 flex flex-col items-center gap-3">
              {/* Not next/image: a data: URL has no host to whitelist and
                  nothing to optimise — it is already a rendered PNG. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={invoice.qrImage}
                alt="QPay QR код"
                width={256}
                height={256}
                // Bigger on a desktop, where this is the only way to pay and
                // the customer is scanning it from arm's length with a phone.
                // `bg-white` бол token зөрчил биш шаардлага: QR уншигдахын
                // тулд цагаан «чимээгүй бүс» хэрэгтэй, гурван theme бүрд
                // адил. Хар дэвсгэр дээр цагаан талбар нь өөрөө ирмэг болдог
                // тул нэмэлт хүрээ хэрэггүй (тэр нь ямар ч тохиолдолд
                // тунгалаг байсан).
                className="size-52 rounded-xl bg-white p-3 md:size-64"
              />
              {/* On a desktop the heading above already says this; the link
                  stays on both, since "open it on my phone" is exactly what a
                  desktop customer wants. */}
              <p className="text-muted-foreground text-center text-xs">
                <span className="hidden md:hidden pointer-coarse:inline">
                  Банкны аппаа онгойлгоод QR уншуулна уу
                  {invoice.shortUrl && " · "}
                </span>
                {invoice.shortUrl && (
                  <a
                    href={invoice.shortUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-foreground underline"
                  >
                    Утсан дээрээ нээх
                  </a>
                )}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="gold-rule" />

      <div className="space-y-3 py-5 md:p-5">
        {error && (
          <p className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm">
            {error}
          </p>
        )}

        {view.mock ? (
          <LoadingButton
            className="w-full"
            loading={checking}
            onClick={onMockConfirm}
          >
            Төлбөр баталгаажуулах (mock)
          </LoadingButton>
        ) : (
          <LoadingButton
            variant="secondary"
            className="w-full"
            loading={checking}
            onClick={onManualCheck}
          >
            <RefreshCw className="size-4" /> Төлбөр шалгах
          </LoadingButton>
        )}
      </div>
    </div>
  );
}

function BankTransfer({ orderNo }: { orderNo: string }) {
  return (
    <div className="space-y-4 py-5 md:p-5">
      <p className="text-sm font-medium">Банкны шилжүүлгээр төлөх</p>
      <p className="text-muted-foreground text-sm">
        Доорх дансанд шилжүүлэг хийж, <strong>гүйлгээний утга</strong> дээр
        захиалгын дугаараа бичнэ үү. Шилжүүлэг бүртгэгдмэгц захиалга
        баталгаажна.
      </p>
      <div className="bg-secondary rounded-md px-3 py-1.5">
        <CopyRow label="Банк" value={BANK_TRANSFER.bank} />
        <CopyRow label="Данс" value={BANK_TRANSFER.account} copy mono />
        <CopyRow label="Хүлээн авагч" value={BANK_TRANSFER.holder} />
        <CopyRow label="Гүйлгээний утга" value={orderNo} copy mono />
      </div>
    </div>
  );
}

function PaidState({
  view,
  deliverOn,
  token,
}: {
  view: PaymentView;
  /** Төлбөр батлагдсаны дараах хүргэх өдөр — сервер ахиулсан байж мэднэ. */
  deliverOn: string | null;
  /** Захиалгын нийтийн хуудас руу — зочин `/account/orders` руу орж чадахгүй. */
  token: string;
}) {
  const owner = view.owner;
  const tier = owner?.tier ?? null;
  const spinsEarned = view.rewards?.spins ?? 0;
  const orderHref = owner
    ? `/account/orders/${owner.orderId}`
    : `/order/${token}`;
  const day = deliverOn ?? earliestDeliveryDay();
  return (
    <div className="mx-auto max-w-lg px-4 pt-6 pb-10 md:pt-10 md:pb-16">
      <PaidHeader
        subline={
          <>
            <span className="text-foreground font-mono font-medium">
              {view.orderNo}
            </span>
            {" · "}Хүргэлт: {monthDay(day)}
          </>
        }
      />

      {/* Толгойн доор — бодитоор авсан урамшуулал (2026-12-21). */}
      <RewardsPanel rewards={view.rewards} />

      {tier && <TierProgressBar before={tier.before} added={tier.added} />}

      {/* Сэтгэгдлийн урамшуулал (0117) — зөвхөн бүртгэлтэй хэрэглэгчид:
          зочин сэтгэгдэл бичиж чадахгүй тул `reviewPoints` нь 0 ирнэ.
          «Сэтгэгдэл бичих» товчны шууд дээр. */}
      {view.reviewPoints > 0 && (
        <p className="text-muted-foreground mt-4 text-xs">
          Захиалсан үнэртнийхээ талаар бодит сэтгэгдэл, мэдрэмжээ хуваалцаад тус
          бүрээс{" "}
          <strong className="text-foreground font-medium tabular-nums">
            +{view.reviewPoints.toLocaleString("mn-MN")} V point
          </strong>{" "}
          цуглуулаарай. Сэтгэгдлээ{" "}
          <Link
            href={owner ? orderHref : "/account/orders"}
            className="text-foreground font-medium underline underline-offset-2"
          >
            «Миний захиалга»
          </Link>{" "}
          хэсэгт бичнэ үү.
        </p>
      )}

      {/* Утсан дээр ч хажуу хажуудаа — эс бөгөөс хоёр дахь товч эхний
          дэлгэцээс доош, доод навигацийн ард орж байв. */}
      <div className="mt-4 grid grid-cols-2 gap-3 md:mt-6">
        <Button asChild variant="secondary" className="flex-1">
          <Link href={orderHref}>Захиалгаа харах</Link>
        </Button>
        {/* Хүрдний эрх авсан бол үндсэн товч нь урамшууллын хэсэгт («Азын
            хүрд эргүүлэх») — энд хоёр дахь үндсэн товч гаргахгүй. */}
        {owner && view.reviewPoints > 0 ? (
          <Button
            asChild
            variant={spinsEarned > 0 ? "secondary" : "default"}
            className="flex-1"
          >
            <Link href={`${orderHref}#review`}>Сэтгэгдэл бичих</Link>
          </Button>
        ) : (
          <Button
            asChild
            variant={spinsEarned > 0 ? "secondary" : "default"}
            className="flex-1"
          >
            <Link href="/catalog">Дэлгүүр үзэх</Link>
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * Түвшний явц (клиент, 2026-12-10): одоогийн түвшин → дараагийнх, өмнөх
 * худалдан авалт нэг өнгөөр, энэ захиалгын нэмэгдэл өөр өнгөөр ургаж
 * гарна. Дарахад түвшний хуудас руу.
 */
function TierProgressBar({ before, added }: { before: number; added: number }) {
  const after = before + added;
  const { tier, next, remaining, ratio } = tierProgress(after);
  const upgraded = tierForSpend(before).key !== tier.key;
  // Шинэ түвшинд шилжсэн бол өмнөх хэсэг нь энэ түвшний мөрөнд байхгүй.
  const beforeRatio = next
    ? Math.min(
        Math.max((before - tier.minSpend) / (next.minSpend - tier.minSpend), 0),
        ratio,
      )
    : 1;
  const addedRatio = next ? ratio - beforeRatio : 0;
  return (
    <Link
      href="/account/tier"
      className="bg-card hover:bg-accent mt-3 block rounded-2xl p-4 text-left transition-colors md:p-5"
    >
      <div className="flex items-center justify-between gap-3 text-xs font-medium">
        <span className="flex items-center gap-1.5">
          <TierGem tier={tier.key} />
          {tier.label}
        </span>
        {next ? (
          <span className="text-muted-foreground flex items-center gap-1.5">
            {next.label}
            <TierGem tier={next.key} />
          </span>
        ) : (
          <span className="text-muted-foreground">Дээд түвшин</span>
        )}
      </div>
      <div
        role="progressbar"
        aria-label="Түвшний явц"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ratio * 100)}
        className="bg-secondary mt-3 flex h-3 overflow-hidden rounded-full"
      >
        {/* Өмнөх худалдан авалт — одоогийн түвшний өнгөөр (Standard мөнгөлөг,
            Gold алтан …). */}
        <div
          className="h-full"
          style={{
            width: `${beforeRatio * 100}%`,
            backgroundColor: TIER_COLOR[tier.key],
          }}
        />
        {/* Энэ захиалгын нэмэгдэл — ногоон (`--done`), өмнөх хэсгийн
            үзүүрээс ургаж гарна. Зүүн ирмэгийн цагаан зураас нь хоёр
            хэсгийг тусгаарлана. */}
        <motion.div
          className={cn(
            "bg-done h-full rounded-r-full",
            beforeRatio > 0 && "border-card border-l-2",
          )}
          initial={{ width: 0 }}
          animate={{ width: `${addedRatio * 100}%` }}
          transition={{ duration: 1, delay: 0.5, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-3 text-xs">
        <span className="text-muted-foreground">
          {upgraded ? (
            <strong className="text-foreground font-medium">
              {tier.label} түвшинд шилжлээ!
            </strong>
          ) : next ? (
            <>
              {next.label} хүртэл{" "}
              <strong className="text-foreground font-medium tabular-nums">
                {formatPrice(remaining)}
              </strong>
            </>
          ) : (
            "Та хамгийн дээд түвшинд байна"
          )}
        </span>
        <motion.span
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 1.2 }}
          className="bg-done/12 text-done inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 font-medium tabular-nums"
        >
          <span className="bg-done size-1.5 rounded-full" aria-hidden />
          Энэ захиалга +{formatPrice(added)}
        </motion.span>
      </div>
    </Link>
  );
}

/**
 * Бэлгийн картын төлбөр орлоо (0179). Хүргэлтгүй — хүргэх өдөр, «Захиалгаа
 * харах»-ын оронд картаа хуваалцах газар руу. Худалдан авагчийн оноо
 * төлбөр орсон даруйд нээгдэнэ (0210, 0222).
 */
function GiftCardPaidState({
  view,
  giftCard,
}: {
  view: PaymentView;
  giftCard: NonNullable<PaymentView["giftCard"]>;
}) {
  return (
    <div className="mx-auto max-w-lg px-4 pt-6 pb-10 md:pt-10 md:pb-16">
      <PaidHeader subline={<>Бэлгийн карт · {formatPrice(view.total)}</>} />

      {/* Далдалсан хаяг + илгээлтийн төлөв + «Картаа харах» нэг дор. */}
      <GiftSendStatusCard giftCard={giftCard} />

      {/* Худалдан авагчийн бодит урамшуулал (0212). */}
      <RewardsPanel rewards={view.rewards} />

      {/* Картын төлсөн дүн түвшний зарцуулалтад орно (0212) — бараатай ижил. */}
      {view.owner?.tier && (
        <TierProgressBar
          before={view.owner.tier.before}
          added={view.owner.tier.added}
        />
      )}

      <div className="mt-4 md:mt-6">
        <Button asChild variant="secondary" className="w-full">
          <Link href="/catalog">Дэлгүүр үзэх</Link>
        </Button>
      </div>
    </div>
  );
}

/** "2026-12-22" → «12 сарын 22». */
function monthDay(day: string): string {
  const [, m, d] = day.split("-");
  return `${Number(m)} сарын ${Number(d)}`;
}

/** Хуучин хуудас сэргэсний дараа бодит төлвийг уншиж буй богино агшин. */
function VerifyingState() {
  return (
    <div
      role="status"
      className="text-muted-foreground mx-auto flex max-w-lg flex-col items-center gap-3 px-4 pt-16 pb-10 text-sm"
    >
      <RefreshCw className="size-5 animate-spin" aria-hidden="true" />
      Захиалгын төлөв шалгаж байна…
    </div>
  );
}

/**
 * «Дараа захиалахаар хадгалах» дарсны дараа энэ хуудас руу буцаж ирсэн
 * (Safari back-swipe, reload, өөр таб). Захиалга цуцлагдаж, нэхэмжлэл нь
 * хүчингүй болсон — QR, апп, «төлнө үү» гэж санал болгохгүй; үргэлжлүүлэх
 * цорын ганц зам бол «Дараа» табын «Захиалах» (шинэ захиалга, шинэ нэхэмжлэл).
 * Сервер `saved_checkouts`-д мөр байгааг баталсан үед л гарна.
 */
function SavedForLaterState() {
  return (
    <div className="mx-auto max-w-lg px-4 pt-6 pb-10 text-center md:pt-10 md:pb-16">
      <span className="bg-secondary text-foreground mx-auto flex size-16 items-center justify-center rounded-full">
        <BookmarkCheck className="size-8" strokeWidth={2} />
      </span>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight text-balance">
        Дараа захиалахаар хадгалсан байна
      </h1>
      <p className="text-muted-foreground mt-2 text-pretty">
        Энэ төлбөрийн нэхэмжлэл хүчингүй болсон. «Миний захиалга» → «Дараа»
        хэсгээс «Захиалах» дарж үргэлжлүүлнэ үү.
      </p>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <Button asChild className="bg-cta text-cta-foreground hover:bg-cta/90">
          <Link href="/account/orders?tab=saved">
            Хадгалсан захиалгаа харах
          </Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href="/catalog">Дэлгүүр үзэх</Link>
        </Button>
      </div>
    </div>
  );
}

/**
 * Захиалга цуцлагдсан.
 *
 * Шалтгааныг ЭНД БҮҮ НЭРЛЭ. Энэ бүрэлдэхүүн нь `status === 'cancelled'`
 * гэдгийг л мэднэ — тэр нь нөөцийн хугацаа дуусснаас (`release_expired_
 * reserves`), хэрэглэгч өөрөө цуцалснаас, эсвэл операторын шийдвэрээс аль нь
 * ч байж болно. Өмнө нь «Төлбөр хийгдээгүй ТУЛ нөөцийн хугацаа дууссан» гэж
 * бичдэг байсан нь оператор гараар цуцалсан үед хэрэглэгчийг буруутгаж,
 * итгэлтэйгээр буруу тайлбарладаг байв. Жинхэнэ шалтгаан нь захиалгын
 * түүхэнд бичигдсэн — `/order/<token>` түүнийг харуулна.
 */
function CancelledState({ token }: { token: string }) {
  return (
    <div className="mx-auto max-w-lg px-4 pt-6 pb-10 text-center md:pt-10 md:pb-16">
      <span className="bg-destructive/10 text-destructive mx-auto flex size-16 items-center justify-center rounded-full">
        <XCircle className="size-8" strokeWidth={2} />
      </span>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">
        Захиалга цуцлагдсан
      </h1>
      <p className="text-muted-foreground mt-2">
        Энэ захиалга цуцлагдсан тул төлбөр хийх боломжгүй. Шалтгааныг захиалгын
        явцаас харна уу — тодорхойгүй бол бидэнтэй холбогдоорой.
      </p>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <Button asChild variant="secondary">
          <Link href={`/order/${token}`}>Захиалгаа харах</Link>
        </Button>
        <Button asChild>
          <Link href="/catalog">Дэлгүүр үзэх</Link>
        </Button>
      </div>
    </div>
  );
}
