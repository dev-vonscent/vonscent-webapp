"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, CalendarClock, Gift, Send, Undo2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingButton } from "@/components/shared/loading-button";
import { FieldError, fieldErrorProps } from "@/components/ui/form-field";
import { DatePicker } from "@/features/admin/components/date-picker";
import { WishlistButton } from "@/features/wishlist/components/wishlist-button";
import { ubDayFromNow } from "@/lib/time";
import { cn } from "@/lib/utils";
import { GIFT_CARD_AMOUNTS, GIFT_CARD_LIMITS } from "@/lib/constants";
import { rateLimitMessage } from "@/lib/rate-limit-client";
import { useProfileSummary } from "@/features/account/use-profile-summary";
import {
  GIFT_CARD_MAX_SCHEDULE_DAYS,
  GIFT_CARD_SEND_HOUR,
  giftCardPurchaseSchema,
  type GiftCardPurchaseInput,
} from "@/lib/validators/gift-card";
import { GENERIC_ERROR, ORDER_MESSAGES } from "../messages";
import { GIFT_CARD_DRAFT_KEY, formatGiftAmount, giftDesignPath } from "../lib";
import type { CardSide } from "../layout";
import type { GiftCardDesign } from "../types";
import { GiftCardMessageBackFace } from "./gift-card-face";
import { GiftCardSides } from "./gift-card-sides";

/**
 * «Хэзээ өгөх вэ» — «Одоо» (`email`, төлбөр орсон даруйд) эсвэл «Тодорхой
 * өдөр» (`scheduled`). «Өөрөө өгнө» (`self`) шинэ худалдан авалтад
 * хаалттай — схем, сервер хоёулаа татгалзана (клиент, 2026-12-21).
 */
const WHEN_OPTIONS = [
  {
    value: "email",
    icon: Send,
    title: "Одоо",
    description:
      "Төлбөр орсон даруйд код, заавар хүлээн авагчийн имэйл рүү очно.",
  },
  {
    value: "scheduled",
    icon: CalendarClock,
    title: "Тодорхой өдөр",
    description: `Сонгосон өдрийн өглөө ${GIFT_CARD_SEND_HOUR}:00 цагт хүлээн авагчийн имэйл рүү очно.`,
  },
] as const;

/**
 * Худалдан авагчид заавал мэдэх ёстой нөхцөл — товч, icon-той 3 багана.
 * Купон/V point-ийн хориг энд бичихгүй: бэлгийн картын төлбөрт тэр UI огт
 * гардаггүй. Дэлгэрэнгүйг (оноо болсны дараа хугацаагүй г.м.) имэйл, хүлээн
 * авагчийн хуудас тайлбарлана.
 */
const RULES = [
  { icon: CalendarClock, text: "1 жилийн хугацаатай" },
  { icon: Undo2, text: "Буцаалтгүй" },
  // Худалдан авагч өөрийн картаа өөрийн дансанд оноо болгож чадахгүй (0210).
  { icon: Gift, text: "Өөртөө ашиглах боломжгүй" },
] as const;

/**
 * Утсан дээр бичих зуур (гар нээлттэй) наалттай карт нуугдаж, талбарын яг
 * дээр жижиг preview гарна (`TypingPreview`). iOS Safari sticky-г layout
 * viewport-д наадаг тул гар нээгдэхэд visual viewport-оо гүйлгэж наалттай
 * картыг дэлгэцнээс гаргадаг — sticky-д найдах аргагүй (WebKit #202120).
 */
const TYPING_FIELDS = [
  "recipientName",
  "recipientEmail",
  "fromName",
  "message",
] as const;
type TypingField = (typeof TYPING_FIELDS)[number];

function typingField(el: EventTarget | null): TypingField | null {
  if (!(el instanceof HTMLElement)) return null;
  const name = el.getAttribute("name");
  return (TYPING_FIELDS as readonly string[]).includes(name ?? "")
    ? (name as TypingField)
    : null;
}

/**
 * Focus авахад толгой + preview (15rem өргөн × 756/1200 + mb-3) + label-ийн
 * мөр талбарын дээр харагдана. Өргөн нь `TypingPreview`-ийнхтэй ижил байх.
 */
const PREVIEW_SCROLL_MARGIN =
  "max-md:scroll-mt-[calc(var(--header-offset)+min(100vw-2rem,15rem)*0.63+2.75rem)]";

/** Preview-гүй талбар (имэйл): толгой + label-ийн мөр. */
const PLAIN_SCROLL_MARGIN =
  "max-md:scroll-mt-[calc(var(--header-offset)+2rem)]";

/**
 * Radio бүлгийн сумны товч: ганц Tab зогсоол, сумаар сэлгэж сонгоно
 * (WAI-ARIA radio pattern).
 */
function radioArrowKeys<T>(
  e: React.KeyboardEvent<HTMLDivElement>,
  values: readonly T[],
  current: T,
  select: (v: T) => void,
) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[
    e.key
  ];
  if (!step) return;
  e.preventDefault();
  const i = Math.max(0, values.indexOf(current));
  const next = (i + step + values.length) % values.length;
  select(values[next]);
  e.currentTarget
    .querySelectorAll<HTMLButtonElement>('[role="radio"]')
    [next]?.focus();
}

/**
 * Маягтын талбарууд DOM-ийн дарааллаар — илгээхэд алдаатай эхнийх нь руу.
 * `amount`-д id байхгүй (radio бүлэг) — `FieldError`-ийн id-аар олно.
 */
const FIELD_ORDER = [
  "sendDay",
  "recipientName",
  "recipientEmail",
  "fromName",
  "message",
  "amount",
] as const;

/**
 * Алдаатай эхний талбар руу. Утсан дээр focus хийвэл гар нээгдэж, бичих
 * горим (`typing`) наалттай картыг нууж дээр нь хоосон зай үлдээдэг, талбар
 * доод цэсний ард орчихдог байв — тиймээс зөвхөн дэлгэцийн голд гүйлгэнэ,
 * хэрэглэгч өөрөө дарж бичнэ. Хулганатай (pointer: fine) бол focus.
 */
function revealFirstError(errors: Partial<Record<string, unknown>>) {
  const name = FIELD_ORDER.find((f) => errors[f]);
  if (!name) return;
  const el =
    document.getElementById(name) ?? document.getElementById(`${name}-error`);
  if (!el) return;
  // Гар нээгдэхгүй төхөөрөмж (компьютер) ба focus авах талбар бол focus;
  // мэдрэгчтэй дэлгэц (tablet ч) эсвэл алдааны мөр бол зөвхөн гүйлгэнэ.
  const focusable = el.matches("input, textarea, button, select");
  if (focusable && window.matchMedia("(pointer: fine)").matches) {
    el.focus();
    return;
  }
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const behavior = reduce ? "auto" : "smooth";
  // Утсан дээр наалттай карт дэлгэцийн дээд ~40%-ийг эзэлдэг тул «голд»
  // гүйлгэвэл богино дэлгэцэд (375×667) талбар картын ард ордог байв.
  // Карт наалдах үеийн доод ирмэгийн доор, label-ийн мөрийг оруулж байрлуулна.
  const sticky = document.querySelector<HTMLElement>("[data-gift-sticky]");
  if (sticky && sticky.offsetHeight > 0) {
    const stuckBottom =
      (parseFloat(getComputedStyle(sticky).top) || 0) + sticky.offsetHeight;
    const top =
      window.scrollY +
      el.getBoundingClientRect().top -
      stuckBottom -
      ERROR_LABEL_SPACE;
    window.scrollTo({ top: Math.max(0, top), behavior });
    return;
  }
  el.scrollIntoView({ block: "center", behavior });
}

/** Алдаатай талбарын дээрх label-ийн мөр + бага зэрэг завсар (px). */
const ERROR_LABEL_SPACE = 40;

function StepLegend({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <legend className="flex items-center gap-2.5 text-base font-semibold">
      <span className="bg-secondary flex size-6 items-center justify-center rounded-full text-xs tabular-nums">
        {n}
      </span>
      {children}
    </legend>
  );
}

/** Хуучин ноорогт `delivery: "self"` байж болно — сэргээхдээ «Одоо» болгоно. */
type Draft = Omit<Partial<GiftCardPurchaseInput>, "delivery"> & {
  delivery?: string;
  savedId?: string;
};

function readDraft(): Draft | null {
  try {
    const raw = sessionStorage.getItem(GIFT_CARD_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}

function writeDraft(values: GiftCardPurchaseInput | null) {
  try {
    if (values)
      sessionStorage.setItem(GIFT_CARD_DRAFT_KEY, JSON.stringify(values));
    else sessionStorage.removeItem(GIFT_CARD_DRAFT_KEY);
  } catch {
    // Хувийн цонх — ноорог хадгалахгүй, урсгал зогсохгүй.
  }
}

/**
 * `/gift-cards/<id>` — нэг загварын маягт: хэзээ өгөх, хүлээн авагч,
 * мэндчилгээ, дүн (gift-cards-plan §2.1). Загварыг жагсаалтаас сонгоно.
 *
 * Сагсгүй (§12-Q2): «Төлбөр төлөх» нь шууд `/pay/<token>`. Зочин бүгдийг
 * харж бөглөнө; илгээх мөчид л нэвтрэлт шаардана.
 */
export function GiftCardPurchase({ design }: { design: GiftCardDesign }) {
  const router = useRouter();
  const { profile, loading: profileLoading } = useProfileSummary();
  const [serverError, setServerError] = React.useState<string | null>(null);
  // Preview-ийн аль тал: дүн сонгоход нүүр, мэндчилгээ бичихэд ар тал руу
  // өөрөө эргэнэ — бичсэн үг шууд харагдана. Сонголтоор гараар ч болно.
  const [side, setSide] = React.useState<CardSide>("front");
  const showBack = () => setSide("back");
  // Утсан дээр бичиж буй талбар — тэр үед наалттай карт нуугдаж, талбарын
  // дээр жижиг preview гарна (`TYPING_FIELDS`-ийн тайлбар).
  const [typing, setTyping] = React.useState<TypingField | null>(null);
  const onFormFocus = (e: React.FocusEvent<HTMLFormElement>) => {
    const field = typingField(e.target);
    if (field) setTyping(field);
  };
  const onFormBlur = (e: React.FocusEvent<HTMLFormElement>) => {
    // Талбараас талбар руу шилжихэд (гарын «дараах») preview алга болоод
    // дахин гарч хуудсыг үсрүүлэхгүй — дараагийн focus өөрөө солино.
    if (typingField(e.relatedTarget)) return;
    setTyping(null);
  };
  // Идемпотентын түлхүүр: давхар дарахад нэг захиалга; алдааны дараа шинэ.
  const [requestId, setRequestId] = React.useState(() => crypto.randomUUID());
  const renewRequestId = () => setRequestId(crypto.randomUUID());
  const loginHref = `/login?next=${encodeURIComponent(giftDesignPath(design.id))}`;

  const {
    register,
    handleSubmit,
    setValue,
    control,
    reset,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<GiftCardPurchaseInput>({
    resolver: zodResolver(giftCardPurchaseSchema),
    // `revealFirstError` — утсан дээр focus биш гүйлгэлт.
    shouldFocusError: false,
    defaultValues: {
      amount: GIFT_CARD_AMOUNTS[0],
      designId: design.id,
      recipientName: "",
      message: "",
      fromName: "",
      delivery: "email",
      recipientEmail: "",
      sendDay: "",
    },
  });

  // «Дараа захиалах»-аас ирсэн бол захиалга үүсмэгц тэр мөрийг устгана.
  const [savedId, setSavedId] = React.useState<string | null>(null);

  // Нэвтрээд буцаж ирэхэд / «Дараа захиалах»-аас ноорог сэргэнэ. Загвар нь
  // үргэлж энэ хуудасных; хуучин «Өөрөө өгнө» ноорог → «Одоо».
  React.useEffect(() => {
    const draft = readDraft();
    if (!draft) return;
    const { savedId: fromSaved, delivery, ...values } = draft;
    setSavedId(fromSaved ?? null);
    reset({
      ...getValues(),
      ...values,
      delivery: delivery === "scheduled" ? "scheduled" : "email",
      designId: design.id,
    });
  }, [reset, getValues, design.id]);

  // «Хэнээс» хоосон бол нэвтэрсэн хэрэглэгчийн нэрээр. «Б. Болд» → «Болд»
  // (овгийн үсгийг алгасна).
  React.useEffect(() => {
    if (profile?.name && !getValues("fromName")) {
      const parts = profile.name.trim().split(/\s+/u);
      setValue("fromName", parts.find((p) => !p.endsWith(".")) ?? profile.name);
    }
  }, [profile, getValues, setValue]);

  const [amount, recipientName, message, fromName, delivery, sendDay] =
    useWatch({
      control,
      name: [
        "amount",
        "recipientName",
        "message",
        "fromName",
        "delivery",
        "sendDay",
      ],
    });

  async function onSubmit(input: GiftCardPurchaseInput) {
    setServerError(null);
    if (!profile) {
      writeDraft(input);
      router.push(loginHref);
      return;
    }
    try {
      const res = await fetch("/api/gift-cards/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, requestId }),
      });
      const limited = await rateLimitMessage(res);
      if (limited) {
        setServerError(limited);
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        payToken?: string | null;
        error?: string;
        message?: string;
      } | null;
      if (res.status === 401) {
        writeDraft(input);
        router.push(loginHref);
        return;
      }
      if (!res.ok || !data?.payToken) {
        // Татгалзсан (validation, бизнес дүрэм) оролдлогын түлхүүрийг
        // шинэчилнэ — засаад илгээхэд шинэ захиалга. «Үүсч байна» (409
        // ORDER_PENDING) бол хуучин түлхүүрээр л дахин асууна.
        if (data?.error !== "ORDER_PENDING") renewRequestId();
        setServerError(
          data?.message ??
            (data?.error ? ORDER_MESSAGES[data.error] : undefined) ??
            GENERIC_ERROR,
        );
        return;
      }
      writeDraft(null);
      if (savedId) {
        void fetch(`/api/account/saved-checkouts/${savedId}`, {
          method: "DELETE",
          keepalive: true,
        }).catch(() => undefined);
      }
      router.push(`/pay/${data.payToken}`);
    } catch {
      // Сүлжээ тасарсан — сервер захиалгыг үүсгэсэн байж магадгүй тул ИЖИЛ
      // түлхүүрээр дахин илгээхэд тэр захиалга буцна (давхар үүсэхгүй).
      setServerError(GENERIC_ERROR);
    }
  }

  const messageLength = message?.length ?? 0;
  const faceText = {
    amount,
    recipientName: recipientName ?? "",
    message: message ?? "",
    fromName: fromName ?? "",
  };
  const when =
    WHEN_OPTIONS.find((o) => o.value === delivery) ?? WHEN_OPTIONS[0];
  const selectAmount = (a: number) => {
    setValue("amount", a);
    setSide("front");
  };
  // Талбарын дээрх жижиг preview: зөвхөн утсан дээр, тухайн талбар focus-тай
  // үед. Ар тал (мэндчилгээ) — бичсэн үг шууд харагдана. Дэлгэц уншигчид
  // талбар өөрөө хангалттай тул aria-hidden.
  const typingPreview = (field: TypingField) =>
    typing === field ? (
      <div
        aria-hidden="true"
        className="mx-auto mb-3 w-[min(100%,15rem)] md:hidden"
      >
        <GiftCardMessageBackFace
          design={design}
          text={faceText}
          className="shadow-md"
        />
      </div>
    ) : null;
  const pointsNote = (
    <p className="text-muted-foreground text-center text-xs">
      Хүлээн авагчид{" "}
      <strong className="text-foreground font-semibold">
        {amount.toLocaleString("mn-MN")} V point
      </strong>{" "}
      болж орно
    </p>
  );
  const title = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-muted-foreground text-[11px] tracking-[0.15em] uppercase">
          Бэлгийн карт
        </p>
        <h1
          data-page-title
          className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl"
        >
          {design.title}
        </h1>
      </div>
      <WishlistButton
        giftCardId={design.id}
        className="bg-secondary hover:bg-secondary/70 size-10 shrink-0"
      />
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-12">
      {/* Компьютер: зүүн баганад том карт, наалттай. */}
      <div className="hidden md:block">
        <div className="space-y-3 md:sticky md:top-(--header-offset) md:transition-[top] md:duration-300 md:ease-out">
          <GiftCardSides
            design={design}
            text={faceText}
            side={side}
            onSideChange={setSide}
            priority
          />
          {pointsNote}
        </div>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit, revealFirstError)}
        noValidate
        onFocus={onFormFocus}
        onBlur={onFormBlur}
        className="min-w-0 space-y-10"
      >
        {/* Утас: бөглөх зуур карт дээд талд наалттай — бичсэн үг, дүн шууд
            картад гарахыг хардаг. Sticky нь fieldset-үүдтэй НЭГ wrapper-ийн
            шууд хүүхэд байх ёстой (зөвхөн гарчигтай div дотор бол наалдах
            зайгүй — карт шууд гүйчихдэг). Дүнгийн дараа wrapper дуусаж карт
            гүйнэ. */}
        <div>
          {title}
          {/* before: header нуугдахад (`--header-offset` 0.5rem) дээгүүр нь
              гүйж буй маягт харагдахгүй. Тогтмол 0.5rem — offset-ийн өндрөөр
              бол наалдаагүй үед гарчгийг дардаг; mt-4-өөс бага. */}
          {/* Бичих зуур наалдахаа больж (`static`) урсгал дахь байрандаа
              үлдэнэ: iOS гар нээгдэхэд visual viewport-оо гүйлгэж наалттай
              картыг дэлгэцнээс гаргадаг (WebKit #202120). Sticky элемент
              урсгалд зайгаа үргэлж эзэлдэг тул static болгоход хуудас
              үсрэхгүй. Өмнө нь `invisible` байсан — гар нээлттэй үед дээш
              гүйлгэхэд картын зай хоосон цагаан хэвээр үлддэг байв (имэйлд
              жижиг preview ч байхгүй). Одоо дээш гүйлгэхэд карт байрандаа
              харагдана. */}
          <div
            data-gift-sticky
            className={cn(
              "bg-background before:bg-background sticky top-(--header-offset) z-20 -mx-4 mt-4 px-4 pt-1 pb-3 transition-[top] duration-300 ease-out before:absolute before:inset-x-0 before:bottom-full before:h-2 md:hidden",
              typing && "static before:hidden",
            )}
          >
            <GiftCardSides
              design={design}
              text={faceText}
              side={side}
              onSideChange={setSide}
              priority
              className="mx-auto max-w-sm"
              cardClassName="shadow-md"
            />
          </div>

          <div className="mt-10 space-y-10">
            <fieldset className="space-y-4">
              <StepLegend n={1}>Хэзээ өгөх вэ</StepLegend>
              <div
                className="grid grid-cols-2 gap-2"
                role="radiogroup"
                aria-label="Хэзээ өгөх вэ"
                aria-describedby="delivery-hint"
                onKeyDown={(e) =>
                  radioArrowKeys(
                    e,
                    WHEN_OPTIONS.map((o) => o.value),
                    when.value,
                    (v) => setValue("delivery", v),
                  )
                }
              >
                {WHEN_OPTIONS.map((o) => {
                  const selected = delivery === o.value;
                  const Icon = o.icon;
                  return (
                    <button
                      key={o.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      // Radio pattern: бүлэгт ганц Tab зогсоол, сумаар сэлгэнэ.
                      tabIndex={selected ? 0 : -1}
                      onClick={() => setValue("delivery", o.value)}
                      className={cn(
                        "focus-visible:ring-ring flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-semibold outline-none focus-visible:ring-2",
                        selected
                          ? "bg-cta text-cta-foreground"
                          : "bg-secondary hover:bg-secondary/70",
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                      {o.title}
                    </button>
                  );
                })}
              </div>
              <p
                id="delivery-hint"
                className="text-muted-foreground -mt-2 text-xs"
              >
                {when.description}
              </p>
              {delivery === "scheduled" && (
                <div className="space-y-1.5 pt-1">
                  <Label htmlFor="sendDay">Илгээх өдөр</Label>
                  <DatePicker
                    id="sendDay"
                    value={sendDay ?? ""}
                    onChange={(v) =>
                      setValue("sendDay", v, {
                        shouldValidate: Boolean(errors.sendDay),
                      })
                    }
                    min={ubDayFromNow(1)}
                    max={ubDayFromNow(GIFT_CARD_MAX_SCHEDULE_DAYS)}
                    placeholder="Өдөр сонгох"
                    clearable={false}
                    aria-invalid={Boolean(errors.sendDay)}
                    aria-describedby={
                      errors.sendDay ? "sendDay-error" : undefined
                    }
                  />
                  <FieldError id="sendDay" message={errors.sendDay?.message} />
                </div>
              )}
            </fieldset>

            <fieldset className="space-y-4">
              <StepLegend n={2}>Хүлээн авагч</StepLegend>
              <div className="space-y-1.5">
                {typingPreview("recipientName")}
                <Label htmlFor="recipientName">Хүлээн авагчийн нэр</Label>
                <Input
                  placeholder="Жишээ нь: Сараа"
                  autoComplete="off"
                  maxLength={GIFT_CARD_LIMITS.recipientName}
                  className={PREVIEW_SCROLL_MARGIN}
                  {...fieldErrorProps(
                    "recipientName",
                    errors.recipientName?.message,
                  )}
                  {...register("recipientName")}
                  onFocus={showBack}
                />
                <FieldError
                  id="recipientName"
                  message={errors.recipientName?.message}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="recipientEmail">Хүлээн авагчийн имэйл</Label>
                <Input
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  placeholder="saraa@gmail.com"
                  className={PLAIN_SCROLL_MARGIN}
                  {...fieldErrorProps(
                    "recipientEmail",
                    errors.recipientEmail?.message,
                  )}
                  {...register("recipientEmail")}
                />
                <FieldError
                  id="recipientEmail"
                  message={errors.recipientEmail?.message}
                />
                <p className="text-muted-foreground flex gap-2 text-xs">
                  <AlertTriangle
                    className="text-warning mt-px size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  Имэйл хаягаа дахин шалгана уу. Буруу хаяг бичвэл карт өөр хүнд
                  очих эрсдэлтэй.
                </p>
              </div>
            </fieldset>

            <fieldset className="space-y-4">
              <StepLegend n={3}>Мэндчилгээ</StepLegend>
              <div className="space-y-1.5">
                {typingPreview("fromName")}
                <Label htmlFor="fromName">Илгээгчийн нэр</Label>
                <Input
                  placeholder="Таны нэр"
                  autoComplete="given-name"
                  maxLength={GIFT_CARD_LIMITS.fromName}
                  className={PREVIEW_SCROLL_MARGIN}
                  {...fieldErrorProps("fromName", errors.fromName?.message)}
                  {...register("fromName")}
                  onFocus={showBack}
                />
                <FieldError id="fromName" message={errors.fromName?.message} />
              </div>
              <div className="space-y-1.5">
                {typingPreview("message")}
                <div className="flex items-baseline justify-between">
                  <Label htmlFor="message">Мэндчилгээ</Label>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {messageLength}/{GIFT_CARD_LIMITS.message}
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={GIFT_CARD_LIMITS.message}
                  placeholder={
                    design.defaultMessage ??
                    "Хэдэн үгээр сэтгэлээ илэрхийлээрэй"
                  }
                  className={cn(
                    "bg-secondary field-edge flex w-full resize-none rounded-md px-3 py-2 text-base md:text-sm",
                    PREVIEW_SCROLL_MARGIN,
                  )}
                  {...fieldErrorProps("message", errors.message?.message)}
                  {...register("message")}
                  onFocus={showBack}
                />
                <FieldError id="message" message={errors.message?.message} />
              </div>
            </fieldset>

            <fieldset className="space-y-4">
              <StepLegend n={4}>Дүн</StepLegend>
              <div
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                role="radiogroup"
                aria-label="Дүн"
                onKeyDown={(e) =>
                  radioArrowKeys(e, GIFT_CARD_AMOUNTS, amount, selectAmount)
                }
              >
                {GIFT_CARD_AMOUNTS.map((a) => {
                  const selected = a === amount;
                  return (
                    <button
                      key={a}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => selectAmount(a)}
                      className={cn(
                        "focus-visible:ring-ring h-12 rounded-xl text-sm font-semibold tabular-nums outline-none focus-visible:ring-2",
                        selected
                          ? "bg-cta text-cta-foreground"
                          : "bg-secondary hover:bg-secondary/70",
                      )}
                    >
                      {formatGiftAmount(a)}
                    </button>
                  );
                })}
              </div>
              <FieldError id="amount" message={errors.amount?.message} />
            </fieldset>
          </div>
        </div>

        <div className="space-y-4">
          {serverError && (
            <p role="alert" className="text-destructive text-sm">
              {serverError}
            </p>
          )}

          <div className="space-y-2">
            <LoadingButton
              type="submit"
              loading={isSubmitting}
              disabled={profileLoading}
              className="bg-cta text-cta-foreground hover:bg-cta/90 h-12 w-full rounded-xl text-base font-semibold"
            >
              {formatGiftAmount(amount)} — Төлбөр төлөх
            </LoadingButton>
            {!profileLoading && !profile && (
              <p className="text-muted-foreground text-center text-xs">
                <strong className="text-foreground font-medium">
                  Бэлгийн карт авахын тулд нэвтэрнэ үү.
                </strong>{" "}
                Бөглөсөн мэдээлэл тань хадгалагдаж, нэвтэрсний дараа энэ
                хуудсанд буцна.
              </p>
            )}
            <div className="md:hidden">{pointsNote}</div>
          </div>

          <ul className="grid grid-cols-3 gap-2">
            {RULES.map(({ icon: Icon, text }) => (
              <li
                key={text}
                className="bg-secondary/60 text-muted-foreground flex flex-col items-center gap-1.5 rounded-lg px-2 py-3 text-center text-xs/snug"
              >
                <Icon
                  className="text-foreground/70 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>
      </form>
    </div>
  );
}
