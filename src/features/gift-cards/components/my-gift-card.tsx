"use client";

import * as React from "react";
import {
  ChevronDown,
  Copy,
  Download,
  Gift,
  KeyRound,
  Link2,
  Loader2,
  PenLine,
  Share2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { toast } from "@/lib/toast";
import { codeSideColors, type CardSide } from "../layout";
import { formatGiftAmount, GIFT_STATUS_LABEL } from "../lib";
import type { MyGiftCard } from "../types";
import { GiftCardFace, GiftCardMessageBackFace } from "./gift-card-face";
import { CardViewToggle } from "./gift-card-sides";
import { GiftCardSendButton } from "./gift-card-send";

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error("Хуулж чадсангүй. Гараар сонгож хуулна уу.");
  }
}

/** Жагсаалтын жижиг товч — утсан дээр хурууны 44px. */
const ACTION_TOUCH = "max-sm:h-11";

const STATUS_TONE: Record<MyGiftCard["status"], string> = {
  pending: "bg-secondary text-muted-foreground",
  active: "bg-success/10 text-success",
  redeemed: "bg-secondary text-muted-foreground",
  expired: "bg-destructive/10 text-destructive",
  void: "bg-secondary text-muted-foreground",
};

function StatusPill({ status }: { status: MyGiftCard["status"] }) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium",
        STATUS_TONE[status],
      )}
    >
      {GIFT_STATUS_LABEL[status]}
    </span>
  );
}

/**
 * Картын «Код» тал — код (нууц), QR, хугацаа. Нүүртэй ижил 1200×756 харьцаа;
 * хэмжээ нь `cqw`-ээр (GiftCardFace-тэй адил). Өнгө нь `codeSideColors` —
 * загварын overlay өнгө ямар ч байсан код заавал уншигдана.
 */
function GiftCardBack({
  card,
  qrSrc,
  onFlip,
  flipRef,
}: {
  card: MyGiftCard;
  qrSrc: string;
  onFlip: () => void;
  flipRef: React.Ref<HTMLButtonElement>;
}) {
  const u = (px: number) => `${(px / 12).toFixed(3)}cqw`;
  const c = codeSideColors(card.design);
  return (
    <div
      className="@container relative aspect-1200/756 w-full overflow-hidden rounded-2xl"
      style={{ backgroundColor: c.bg, color: c.text }}
    >
      <span
        aria-hidden="true"
        className="brand-mark absolute block aspect-233/240"
        style={{ left: u(64), top: u(48), height: u(72) }}
      />
      <div className="absolute" style={{ left: u(64), top: u(250) }}>
        <div
          className="font-medium tracking-[0.2em] uppercase"
          style={{ fontSize: u(26), color: c.muted }}
        >
          Бэлгийн код
        </div>
        <div
          className="flex items-center"
          style={{ marginTop: u(12), gap: u(18) }}
        >
          <div
            className="font-mono font-bold tracking-wider select-all"
            style={{ fontSize: u(64), lineHeight: 1 }}
          >
            {card.code}
          </div>
          <button
            type="button"
            onClick={() => copy(card.code ?? "", "Код хуулагдлаа.")}
            aria-label="Кодыг хуулах"
            className="relative z-20 flex items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-current"
            // u(64) нь утсан дээр ~19px — хурууны доод хэмжээ 44px.
            style={{
              width: `max(${u(64)}, 2.75rem)`,
              height: `max(${u(64)}, 2.75rem)`,
              backgroundColor: `${c.text.slice(0, 7)}1a`,
            }}
          >
            <Copy className="size-[45%]" aria-hidden="true" />
          </button>
        </div>
        {card.expiresAt && (
          <div
            style={{
              marginTop: u(24),
              fontSize: u(28),
              lineHeight: 1.35,
              maxWidth: u(700),
              color: c.muted,
            }}
          >
            {formatDate(card.expiresAt)} хүртэл оноо болгох боломжтой
          </div>
        )}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- жижиг PNG, optimizer хэрэггүй */}
      <img
        src={qrSrc}
        alt="Бэлгийн хуудас руу орох QR"
        className="absolute rounded-[3cqw] bg-white"
        style={{
          right: u(64),
          top: u(190),
          width: u(300),
          height: u(300),
          padding: u(14),
        }}
      />
      <div
        className="absolute"
        style={{
          left: u(64),
          bottom: u(48),
          fontSize: u(24),
          color: c.muted,
        }}
      >
        vonscent.mn
      </div>
      {/* Ар тал дээр дахин дарахад нүүр рүү — хуулах товч (z-20) дээгүүр. */}
      <button
        ref={flipRef}
        type="button"
        onClick={onFlip}
        aria-label="Картыг дараагийн тал руу эргүүлэх"
        className="focus-visible:ring-ring focus-visible:ring-offset-background absolute inset-0 z-10 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
      />
    </div>
  );
}

type CardView = "front" | "message" | "code";

const VIEW_OPTIONS = {
  front: { value: "front", label: "Нүүр", icon: Gift },
  message: { value: "message", label: "Мэндчилгээ", icon: PenLine },
  code: { value: "code", label: "Код", icon: KeyRound },
} as const satisfies Record<
  CardView,
  { value: CardView; label: string; icon: typeof Gift }
>;

const DOWNLOAD_LABEL: Record<CardSide, string> = {
  front: "Нүүр тал",
  back: "Мэндчилгээ тал",
};

/**
 * «Зураг татах» — JPEG (`?download=1`, 2x). `<a download>` биш fetch: дарсны
 * дараа 1–3 секунд юу ч болохгүй байсан тул товч дээр ачааллыг харуулна.
 */
function DownloadMenu({
  token,
  className,
}: {
  token: string;
  className?: string;
}) {
  const [busy, setBusy] = React.useState<CardSide | null>(null);

  async function download(side: CardSide) {
    setBusy(side);
    try {
      const res = await fetch(
        `/api/gift-cards/${token}/image?download=1&side=${side}`,
      );
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const name =
        /filename="([^"]+)"/u.exec(
          res.headers.get("Content-Disposition") ?? "",
        )?.[1] ?? "vonscent-gift-card.jpg";
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      // Safari татаж эхлэхээс өмнө URL-ийг цуцалбал файл хоосон ирдэг.
      setTimeout(() => URL.revokeObjectURL(href), 10_000);
    } catch {
      toast.error("Зураг татаж чадсангүй. Дахин оролдоно уу.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className={className}
          disabled={busy !== null}
          aria-busy={busy !== null}
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="size-4" aria-hidden="true" />
          )}
          {busy ? "Татаж байна…" : "Зураг татах"}
          {!busy && (
            <ChevronDown className="size-3.5 opacity-60" aria-hidden="true" />
          )}
        </Button>
      </DropdownMenuTrigger>
      {/* Дотор булан = гадна булан − padding (16 − 6px). Анхдагч мөр нь
          `rounded-xl` (18px) — хайрцагаасаа (`rounded-2xl` 16px) том тул
          ирмэгээ дагахгүй хачин харагдаж байв. */}
      <DropdownMenuContent align="start" className="min-w-44">
        {(Object.keys(DOWNLOAD_LABEL) as CardSide[]).map((side) => (
          <DropdownMenuItem
            key={side}
            className="rounded-[calc(var(--radius-2xl)-0.375rem)]"
            onSelect={() => void download(side)}
          >
            {DOWNLOAD_LABEL[side]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * «Миний бэлгийн карт»-ын нэг карт (gift-cards-plan §2.2). Доорх сонголтоор
 * Нүүр / Мэндчилгээ (бичсэн үг) / Код (зөвхөн хуваалцах боломжтой — миний
 * авсан, ашиглагдаагүй карт). Карт дээр дарахад дараагийн тал руу эргэнэ.
 */
export function MyGiftCardItem({
  card,
  url,
}: {
  card: MyGiftCard;
  /** `/gift/<token>` бүтэн холбоос — зөвхөн хуваалцах боломжтой үед. */
  url: string | null;
}) {
  const shareable = Boolean(card.code && card.token && url);
  const views: CardView[] = shareable
    ? ["front", "message", "code"]
    : ["front", "message"];
  const [viewState, setViewState] = React.useState<CardView>("front");
  // Код оноо болгогдоход `router.refresh()` «Код» талыг авдаг ч state үлддэг —
  // тэр үед нүүр рүү буцна.
  const view = views.includes(viewState) ? viewState : "front";
  const flipped = view !== "front";
  // Ар талд сүүлд харуулсан агуулга — нүүр рүү эргэх хөдөлгөөний үеэр ар
  // тал хоосорч анивчихгүй.
  const [backView, setBackView] =
    React.useState<Exclude<CardView, "front">>("message");
  const shownBack = flipped ? view : backView;
  // Ар тал анх эргүүлэх хүртэл render хийхгүй — 28 карттай хуудсанд харагдахгүй
  // мэндчилгээний дэвсгэр зураг бүгд шууд ачаалагдаж байв.
  const [backMounted, setBackMounted] = React.useState(false);
  const select = (v: CardView) => {
    if (v !== "front") {
      setBackView(v);
      setBackMounted(true);
    }
    setViewState(v);
  };

  const frontRef = React.useRef<HTMLButtonElement>(null);
  const backRef = React.useRef<HTMLButtonElement>(null);
  // Карт дээр дарж эргүүлсэн бол focus нөгөө тал руу — далд тал `inert` тул
  // focus тэнд үлдэхгүй. Toggle-оор сольсон бол focus toggle дээрээ үлдэнэ.
  const focusFlip = React.useRef(false);
  React.useEffect(() => {
    if (!focusFlip.current) return;
    focusFlip.current = false;
    (flipped ? backRef : frontRef).current?.focus({ preventScroll: true });
  }, [flipped, view]);
  const tapNext = () => {
    focusFlip.current = true;
    select(views[(views.indexOf(view) + 1) % views.length]!);
  };

  const [canShare, setCanShare] = React.useState(false);
  React.useEffect(() => {
    setCanShare(typeof navigator !== "undefined" && "share" in navigator);
  }, []);

  const bought = card.role === "bought";
  const done = card.status === "redeemed" || card.status === "expired";

  async function share() {
    if (!url) return;
    try {
      await navigator.share({
        title: "Vonscent бэлгийн карт",
        text: `${card.recipientName}, танд Vonscent-ийн бэлгийн карт илгээлээ.`,
        url,
      });
    } catch {
      // Хэрэглэгч цуцалсан.
    }
  }

  const meta = bought
    ? card.status === "redeemed" && card.redeemedAt
      ? `${formatDate(card.redeemedAt)}-нд оноо болгосон`
      : card.status === "expired"
        ? "Хугацаа дууссан — ашиглагдаагүй"
        : card.recipientEmail
          ? card.sentAt
            ? `${card.recipientEmail} руу илгээсэн`
            : card.sendAt && new Date(card.sendAt) > new Date()
              ? `${card.recipientEmail} руу ${formatDate(card.sendAt)}-нд илгээгдэнэ`
              : `${card.recipientEmail} руу илгээгдэнэ`
          : "Та өөрөө өгнө — холбоос эсвэл кодоо хуваалцаарай"
    : `${card.redeemedAt ? `${formatDate(card.redeemedAt)}-нд ` : ""}${(card.points ?? card.amount).toLocaleString("mn-MN")} V point дансанд орсон`;

  return (
    <li
      id={`order-${card.orderId}`}
      className="min-w-0 scroll-mt-[calc(var(--header-offset)+1rem)]"
    >
      <div className="perspective-[1600px]">
        <div
          className={cn(
            "relative transition-transform duration-500 ease-out transform-3d motion-reduce:transition-none",
            flipped && "rotate-y-180",
          )}
        >
          <div className="backface-hidden" inert={flipped}>
            <GiftCardFace
              design={card.design}
              text={card}
              className={cn(done && "grayscale")}
            />
            <button
              ref={frontRef}
              type="button"
              onClick={tapNext}
              className="focus-visible:ring-ring focus-visible:ring-offset-background absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
              aria-label="Картыг эргүүлж мэндчилгээг харах"
            />
          </div>
          <div
            className="absolute inset-0 rotate-y-180 backface-hidden"
            inert={!flipped}
          >
            {!backMounted ? null : shownBack === "code" && card.token ? (
              <GiftCardBack
                card={card}
                qrSrc={`/api/gift-cards/${card.token}/qr`}
                onFlip={tapNext}
                flipRef={backRef}
              />
            ) : (
              <div className="relative">
                <GiftCardMessageBackFace
                  design={card.design}
                  text={card}
                  className={cn(done && "grayscale")}
                />
                <button
                  ref={backRef}
                  type="button"
                  onClick={tapNext}
                  className="focus-visible:ring-ring focus-visible:ring-offset-background absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                  aria-label="Картыг дараагийн тал руу эргүүлэх"
                />
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="mt-2 flex justify-center">
        <CardViewToggle
          options={views.map((v) => VIEW_OPTIONS[v])}
          value={view}
          onChange={select}
        />
      </div>

      <div className="mt-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">
            {bought ? card.recipientName : `Илгээгч: ${card.fromName}`}
            <span className="text-muted-foreground font-normal">
              {" · "}
              {formatGiftAmount(card.amount)}
            </span>
          </p>
          <p className="text-muted-foreground mt-0.5 line-clamp-2 text-sm wrap-break-word">
            {meta}
          </p>
        </div>
        <StatusPill status={card.status} />
      </div>

      {shareable && url && (
        <div className="mt-3 flex flex-wrap gap-2">
          {canShare ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className={ACTION_TOUCH}
              onClick={share}
            >
              <Share2 className="size-4" aria-hidden="true" />
              Хуваалцах
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className={ACTION_TOUCH}
              onClick={() =>
                copy(url, "Холбоос хуулагдлаа — Messenger-ээр илгээж болно.")
              }
            >
              <Link2 className="size-4" aria-hidden="true" />
              Холбоос хуулах
            </Button>
          )}
          {/* Нүүр эсвэл мэндчилгээ (код, QR-гүй) — Messenger, story-д. */}
          <DownloadMenu token={card.token!} className={ACTION_TOUCH} />
          <GiftCardSendButton
            cardId={card.id}
            currentEmail={card.recipientEmail}
            sent={Boolean(card.sentAt)}
            size="sm"
            className={ACTION_TOUCH}
          />
        </div>
      )}
    </li>
  );
}
