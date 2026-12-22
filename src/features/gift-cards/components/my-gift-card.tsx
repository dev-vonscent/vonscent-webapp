"use client";

import * as React from "react";
import {
  ChevronDown,
  Clock,
  Copy,
  Download,
  Gift,
  KeyRound,
  Link2,
  Loader2,
  Mail,
  MailCheck,
  PenLine,
  Send,
  Settings2,
  Share2,
  TriangleAlert,
  type LucideIcon,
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
import { formatGiftAmount, GIFT_STATUS_LABEL, GIFT_STATUS_TONE } from "../lib";
import type { MyGiftCard } from "../types";
import { formatScheduledLong, type GiftSendStatus } from "../send-status";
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

/** Намдуу хоёрдогч үйлдэл — утсан дээр хурууны 44px. */
/** Хоёр баганат мөрийн товч: баганаа дүүргэж, дүрс+текст голлоно. */
const QUIET_ACTION =
  "text-muted-foreground hover:bg-accent hover:text-foreground h-11 w-full min-w-0 justify-center rounded-full px-3.5 sm:h-10";

function StatusPill({ status }: { status: MyGiftCard["status"] }) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium",
        GIFT_STATUS_TONE[status],
      )}
    >
      {GIFT_STATUS_LABEL[status]}
    </span>
  );
}

type SendView = {
  icon: LucideIcon;
  tone: "ok" | "warn" | "muted";
  title: string;
  /** Гарчгийн доорх мөрүүд (огноо, хаяг). */
  lines: string[];
  /** Зөвхөн асуудалтай төлөвт — шаардлагатай тайлбар. */
  note?: string;
  /** `primary` = картын үндсэн үйлдэл (амжилтгүй үед), бусад нь намдуу. */
  action: "primary" | "quiet";
  label?: string;
  actionIcon?: LucideIcon;
};

/**
 * Хүлээн авагчийн имэйлийн төлөв → харагдац. Дүрэм нь амжилтын хуудастай
 * нэг (`send-status.ts`, сервер тооцно); энд зөвхөн текст. Баттай мэдэхгүй
 * төлвийг таамаглахгүй — саармаг.
 */
function sendView(status: GiftSendStatus | null, email: string): SendView {
  const s = status ?? { kind: "unknown" as const };
  switch (s.kind) {
    case "sent":
      return {
        icon: MailCheck,
        tone: "ok",
        title: "Имэйл илгээсэн",
        lines: [email],
        action: "quiet",
      };
    case "scheduled":
      return {
        icon: Clock,
        tone: "muted",
        title: "Илгээлт товлосон",
        lines: [formatScheduledLong(s.at), email],
        action: "quiet",
        label: "Илгээлтийн тохиргоо",
        actionIcon: Settings2,
      };
    case "sending":
      return {
        icon: Send,
        tone: "muted",
        title: "Имэйл илгээж байна",
        lines: [email],
        action: "quiet",
      };
    case "retrying":
      return {
        icon: Clock,
        tone: "warn",
        title: "Имэйл илгээхэд түр саатлаа",
        lines: [email],
        note: "Та одоохондоо юу ч хийх шаардлагагүй.",
        action: "quiet",
      };
    case "failed":
      return {
        icon: TriangleAlert,
        tone: "warn",
        title: "Имэйл илгээж чадсангүй",
        lines: [email],
        note: "Хүлээн авагчийн хаягийг шалгана уу.",
        action: "primary",
      };
    default:
      return {
        icon: Mail,
        tone: "muted",
        title: "Илгээлтийн төлөв тодорхойгүй",
        lines: [email],
        action: "quiet",
      };
  }
}

/**
 * Урт имэйлийг «@»-ийн өмнө тасална. Багтахгүй бол `wrap-anywhere` хаягийг
 * бүтнээр нь уншигдахаар хаана ч тасална (дэлгэцээс халихгүй).
 */
function SoftBreaks({ text }: { text: string }) {
  const at = text.lastIndexOf("@");
  if (at <= 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <wbr />
      {text.slice(at)}
    </>
  );
}

const TONE_ICON: Record<SendView["tone"], string> = {
  ok: "text-done",
  warn: "text-warning",
  muted: "text-muted-foreground",
};

/**
 * Картын имэйл илгээлтийн хэсэг — дүрс, гарчиг, хаяг (нэг удаа), асуудалтай
 * үед тайлбар, имэйлийн үйлдэл. Картын ашиглалтын төлөв («Ашиглаагүй»)-өөс
 * тусдаа. `action` нь тухайн картын илгээх цонх (өөр картын цонх биш).
 */
function SendPanel({
  view,
  action,
}: {
  view: SendView;
  action: (props: {
    label?: string;
    icon?: LucideIcon;
    variant: "default" | "ghost";
    className: string;
  }) => React.ReactNode;
}) {
  const Icon = view.icon;
  return (
    <section
      aria-label="Имэйл илгээлт"
      className="bg-secondary mt-3 flex flex-col rounded-2xl p-3.5 sm:flex-1"
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "bg-background flex size-9 shrink-0 items-center justify-center rounded-xl",
            TONE_ICON[view.tone],
          )}
        >
          <Icon className="size-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold">{view.title}</p>
          {view.lines.map((line) => (
            <p
              key={line}
              className="text-muted-foreground mt-0.5 wrap-anywhere"
            >
              <SoftBreaks text={line} />
            </p>
          ))}
        </div>
      </div>
      {view.note && (
        <>
          <div className="gold-rule mt-3" />
          <p className="mt-2.5 flex items-start gap-2 text-sm">
            <span
              className="bg-warning mt-1.75 size-1.5 shrink-0 rounded-full"
              aria-hidden="true"
            />
            {view.note}
          </p>
        </>
      )}
      {/* Desktop-д нэг мөрийн хоёр картын хэсэг ижил өндөртэй — үйлдэл доод
          ирмэгтээ буухад доорх хуваалцах мөрүүд нэг шугамд таарна. */}
      <div className="pt-3 sm:mt-auto">
        {view.action === "primary"
          ? action({
              label: view.label,
              icon: view.actionIcon ?? Send,
              variant: "default",
              className:
                "bg-cta text-cta-foreground hover:bg-cta/90 h-11 w-full rounded-xl font-semibold",
            })
          : action({
              label: view.label,
              icon: view.actionIcon,
              variant: "ghost",
              className:
                "bg-background hover:bg-accent h-11 rounded-full px-4 sm:h-9",
            })}
      </div>
    </section>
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
  // Намдуу мөрөнд (`ghost`) — имэйлийн үйлдлээс доогуур эрэмбэ.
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
          variant="ghost"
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
        : null
    : `${card.redeemedAt ? `${formatDate(card.redeemedAt)}-нд ` : ""}${(card.points ?? card.amount).toLocaleString("mn-MN")} V point дансанд орсон`;

  return (
    <li
      id={`order-${card.orderId}`}
      className="flex min-w-0 scroll-mt-[calc(var(--header-offset)+1rem)] flex-col"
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
          {meta && (
            <p className="text-muted-foreground mt-0.5 line-clamp-2 text-sm wrap-break-word">
              {meta}
            </p>
          )}
        </div>
        <StatusPill status={card.status} />
      </div>

      {/* Имэйл илгээлт — картын ашиглалтын төлвөөс («Ашиглаагүй») тусдаа. */}
      {bought && !done && card.recipientEmail && (
        <SendPanel
          view={sendView(card.sendStatus, card.recipientEmail)}
          action={(p) =>
            shareable ? (
              <GiftCardSendButton
                cardId={card.id}
                currentEmail={card.recipientEmail}
                sent={
                  Boolean(card.sentAt) ||
                  card.sendStatus?.kind === "failed" ||
                  card.sendStatus?.kind === "retrying"
                }
                scheduledFor={card.sentAt ? null : card.sendAt}
                size="sm"
                {...p}
              />
            ) : null
          }
        />
      )}

      {/* Хуваалцах, зураг татах — намдуу хоёрдогч мөр. Картын контентын
          бүтэн өргөнд ижил хоёр багана, товч бүр баганадаа голлоно (өмнө нь
          зүүн тийш шахагдаж баруун талд сул зай үлддэг байв). */}
      {shareable && url && (
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {canShare ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className={QUIET_ACTION}
              onClick={share}
            >
              <Share2 className="size-4" aria-hidden="true" />
              Хуваалцах
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className={QUIET_ACTION}
              onClick={() =>
                copy(url, "Холбоос хуулагдлаа — Messenger-ээр илгээж болно.")
              }
            >
              <Link2 className="size-4" aria-hidden="true" />
              Холбоос хуулах
            </Button>
          )}
          {/* Нүүр эсвэл мэндчилгээ (код, QR-гүй) — Messenger, story-д. */}
          <DownloadMenu token={card.token!} className={QUIET_ACTION} />
        </div>
      )}
    </li>
  );
}
