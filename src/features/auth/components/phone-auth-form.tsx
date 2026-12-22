"use client";

import * as React from "react";
import { safeNext } from "@/lib/safe-next";
import { cn } from "@/lib/utils";
import {
  FieldError,
  fieldErrorClass,
  fieldErrorProps,
} from "@/components/ui/form-field";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CircleCheck, MessageSquareText, RotateCw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/shared/loading-button";
import { Separator } from "@/components/ui/separator";
import { DigitInput } from "@/components/ui/digit-input";
import { createClient } from "@/lib/supabase/browser";
import { toast } from "@/lib/toast";
import { useVerifyMn } from "@/features/auth/use-verify-mn";
import { useSmsOtp } from "@/features/auth/use-sms-otp";
import { OtpCodeStep } from "@/features/auth/components/otp-code-step";
import { useFeatureFlag } from "@/components/feature-flags";
import { SmsSendInstruction } from "@/features/auth/components/sms-send-instruction";

type Mode = "login" | "register" | "forgot";

const COPY: Record<Mode, { title: string; subtitle: string; cta: string }> = {
  login: {
    title: "Нэвтрэх",
    subtitle: "Утасны дугаар, нууц кодоо оруулна уу",
    cta: "Нэвтрэх",
  },
  register: {
    title: "Бүртгүүлэх",
    subtitle: "Утасны дугаараа баталгаажуулна",
    cta: "Бүртгүүлэх",
  },
  forgot: {
    title: "Нууц код сэргээх",
    subtitle: "Дугаараа дахин баталгаажуулж шинэ нууц код тохируулна",
    cta: "Нууц код солих",
  },
};

/** Бүртгэл / нууц код сэргээхийн 1·2·3 алхам заагч — хэрэглэгч хаана явж буйгаа мэднэ. */
function StepIndicator({ step }: { step: 1 | 2 | 3 }) {
  return (
    <div className="flex items-center justify-center gap-2">
      {([1, 2, 3] as const).map((n) => (
        <React.Fragment key={n}>
          {n > 1 && (
            <span
              className={`h-px w-6 ${n <= step ? "bg-gold" : "bg-foreground/15"}`}
            />
          )}
          {n < step ? (
            <span className="text-gold flex size-6.5 items-center justify-center rounded-full border-[1.5px] border-current! text-[13px]">
              ✓
            </span>
          ) : n === step ? (
            <span className="bg-foreground text-background flex size-6.5 items-center justify-center rounded-full text-xs font-bold">
              {n}
            </span>
          ) : (
            <span className="text-muted-foreground border-foreground/15! flex size-6.5 items-center justify-center rounded-full border-[1.5px] text-xs font-semibold">
              {n}
            </span>
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

/** Staggered entrance for the form blocks. */
function Reveal({
  delay,
  children,
  className,
}: {
  delay: number;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`animate-fade-up ${className ?? ""}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

/**
 * Нэвтэрсний дараа сайт руу — хуудсыг бүтнээр ачаална.
 *
 * `router.refresh(); router.push(next)` байсан. Нэвтрээгүй үед доод цэсний
 * «Профайл» холбоос `/account`-ийг prefetch хийхэд middleware `/login` руу
 * redirect буцаадаг бөгөөд Next.js router үүнийг кэшэлдэг; `refresh()` тэр
 * кэшийг цэвэрлэдэггүй (`push()` нь хүлээгдэж буй refresh-ийг цуцалдаг ч), тул
 * нэвтэрсэн хүн дахин нэвтрэх хуудас руу буцдаг байв — vercel/next.js#88937.
 * Бүтэн ачаалал router, TanStack Query, header-ийн бүх кэшийг нэг дор
 * цэвэрлэнэ; сагс, хүслийн жагсаалт localStorage-д тул алдагдахгүй.
 *
 * `replace` — түүхэнд `/login` үлдэхгүй: Back дарахад нэвтрэх форм биш, түүнээс
 * өмнөх хуудас гарна. `next` нь `safeNext`-ээр цэвэрлэгдсэн дотоод зам.
 */
function enterSite(next: string) {
  window.location.replace(next);
}

/**
 * Утас + 4 оронтой passcode-той нэвтрэлт.
 * register/forgot: дугаар баталгаажуулах → passcode тохируулах хоёр алхам.
 *
 * Баталгаажуулалт хоёр замтай (docs/planning/sms-otp-wesend-plan.md):
 * - туг `sms_otp` асаалттай: бид 6 оронтой код илгээнэ (WeSend);
 * - хаалттай, эсвэл WeSend-д асуудал гарвал (fallback): хэрэглэгч өөрөө
 *   144773 руу SMS илгээнэ (verify.mn MO-SMS).
 * Хоёулаа эцэст нь нэг `sessionId` өгч, register/reset нь ялгаагүй.
 */
export function PhoneAuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const params = useSearchParams();
  // Сайтаас гаргах `next`-ийг хаяна (open redirect).
  const next = safeNext(params.get("next"));
  /**
   * `?next=` нь login ↔ register хооронд үсрэхэд хадгалагдах ёстой: checkout-
   * оос ирсэн хүн «Бүртгэлтэй юу? Нэвтрэх» дараад буцах замаа алдвал энэ
   * параметрийн бүх утга алга болно.
   */
  const withNext = React.useCallback(
    (path: string) =>
      next && next !== "/" ? `${path}?next=${encodeURIComponent(next)}` : path,
    [next],
  );

  const [phone, setPhone] = React.useState("");
  const [fullName, setFullName] = React.useState("");
  const [nameError, setNameError] = React.useState<string>();
  const [passcode, setPasscode] = React.useState("");
  const [passcode2, setPasscode2] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  // Амжилттай болсны дараа шинэ хуудас ачаалагдтал шилжих төлөвт үлдэнэ.
  // Үүнгүйгээр `finally` нь loading-ийг тэглээд товч «Нэвтрэх» рүү буцаж,
  // хэрэглэгч дахин дардаг байсан (мобайлд ялангуяа — навигаци удаан).
  const [leaving, setLeaving] = React.useState(false);

  const passcodeRef = React.useRef<HTMLInputElement>(null);
  const passcode2Ref = React.useRef<HTMLInputElement>(null);

  const verify = useVerifyMn();
  const otp = useSmsOtp();
  const otpEnabled = useFeatureFlag("sms_otp");
  // WeSend энэ дугаарт ажиллахгүй бол (fallback) тухайн дугаарыг verify.mn-
  // ээр үргэлжлүүлнэ. Дугаараа солибол дахин WeSend-ээс эхэлнэ: provider_failed
  // / unsupported_number нь ихэвчлэн нэг дугаар, операторт хамаатай.
  const [legacyPhone, setLegacyPhone] = React.useState<string | null>(null);
  const legacy = legacyPhone !== null && legacyPhone === phone;
  const smsOtp = otpEnabled && !legacy;
  const intent = mode === "register" ? "register" : "reset";

  // WeSend-ийн талын асуудал → хэрэглэгчийг зогсоохгүй, verify.mn-ээр.
  React.useEffect(() => {
    if (otp.stage !== "fallback") return;
    // Мэдэгдлийг toast биш, SMS илгээх картын дээд талд нэг мөрөөр (доор).
    setLegacyPhone(phone);
    otp.reset();
    verify.start(phone, intent);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fallback-ийн мөчид нэг удаа
  }, [otp.stage]);

  const isVerified = smsOtp
    ? otp.stage === "verified"
    : verify.stage === "verified";
  const verifiedSessionId = smsOtp ? otp.sessionId : verify.session?.sessionId;
  const otpCodeStep =
    smsOtp &&
    otp.sessionId !== null &&
    (otp.stage === "code" ||
      otp.stage === "checking" ||
      otp.stage === "sending");
  const waitingStep = !smsOtp && verify.stage === "waiting";
  const inStep2 = otpCodeStep || waitingStep;

  const { reset: resetVerifyMn } = verify;
  const { reset: resetOtp } = otp;
  const resetVerification = React.useCallback(() => {
    resetVerifyMn();
    resetOtp();
  }, [resetVerifyMn, resetOtp]);

  // Баталгаажуулалтын алдаа, хугацаа дуусахыг toast-оор мэдэгдэнэ.
  React.useEffect(() => {
    if (verify.stage === "error" && verify.error) toast.error(verify.error);
    if (verify.stage === "expired") {
      toast.error("Хугацаа дууслаа — SMS илгээгдээгүй байна.");
    }
  }, [verify.stage, verify.error]);

  const validPhone = /^\d{8}$/u.test(phone);
  const validPasscode = /^\d{4}$/u.test(passcode);

  const doLogin = React.useCallback(
    async (code?: string) => {
      const pc = code ?? passcode;
      if (loading || leaving) return;
      if (!/^\d{8}$/u.test(phone) || !/^\d{4}$/u.test(pc)) return;
      setLoading(true);
      try {
        const res = await fetch("/api/auth/phone/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone, passcode: pc }),
        });
        if (res.ok) {
          setLeaving(true);
          enterSite(next);
          return;
        }
        const body = (await res.json().catch(() => null)) as {
          error?: string;
          minutes?: number;
          left?: number;
          message?: string;
        } | null;
        // Алдааг toast-оор — форм дотор зай эзлэхгүй, layout shift үгүй.
        if (body?.error === "LOCKED") {
          toast.error(
            `Хэт олон буруу оролдлого. ${body.minutes ?? 15} минутын дараа дахин оролдоно уу.`,
          );
        } else if (body?.error === "RATE_LIMITED" && body.message) {
          toast.error(body.message);
        } else if (body?.error === "BLOCKED") {
          toast.error(
            "Таны бүртгэл хориглогдсон байна. Дэлгүүртэй холбогдоно уу.",
          );
        } else if (body?.error === "WRONG_CREDENTIALS") {
          toast.error(
            `Дугаар эсвэл нууц код буруу байна.${
              body.left ? ` (${body.left} оролдлого үлдсэн)` : ""
            }`,
          );
          setPasscode("");
          passcodeRef.current?.focus();
        } else {
          toast.error("Нэвтэрч чадсангүй. Дахин оролдоно уу.");
        }
      } catch {
        toast.error("Сүлжээний алдаа гарлаа.");
      } finally {
        setLoading(false);
      }
    },
    [loading, leaving, phone, passcode, next],
  );

  async function submitPasscode(e: React.FormEvent) {
    e.preventDefault();
    if (passcode !== passcode2) {
      toast.error("Нууц код хоорондоо таарахгүй байна.");
      setPasscode2("");
      return;
    }
    if (!verifiedSessionId) return;
    if (loading || leaving) return;
    setLoading(true);
    try {
      const res = await fetch(
        mode === "register"
          ? "/api/auth/phone/register"
          : "/api/auth/phone/reset",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: verifiedSessionId,
            passcode,
            ...(mode === "register" ? { fullName } : {}),
          }),
        },
      );
      if (res.ok) {
        setLeaving(true);
        enterSite(next);
        return;
      }
      const body = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (body?.error === "ALREADY_REGISTERED") {
        toast.error("Бүртгэлтэй дугаар байна. Нэвтэрнэ үү.");
      } else if (body?.error === "NOT_REGISTERED") {
        toast.error("Энэ дугаар бүртгэлгүй байна. Эхлээд бүртгүүлнэ үү.");
      } else if (body?.error === "BLOCKED") {
        toast.error(
          "Таны бүртгэл хориглогдсон байна. Дэлгүүртэй холбогдоно уу.",
        );
      } else if (body?.error === "NOT_VERIFIED") {
        toast.error(
          "Баталгаажуулалт хүчингүй боллоо. Дахин баталгаажуулна уу.",
        );
        resetVerification();
      } else {
        toast.error("Алдаа гарлаа. Дахин оролдоно уу.");
      }
    } catch {
      toast.error("Сүлжээний алдаа гарлаа.");
    } finally {
      setLoading(false);
    }
  }

  // Имэйл нэвтрэлт — зөвхөн хөгжүүлэлтийн орчинд, тестийн бүртгэлд зориулав.
  const [devEmailOpen, setDevEmailOpen] = React.useState(false);
  const [devEmail, setDevEmail] = React.useState("");
  const [devPassword, setDevPassword] = React.useState("");
  // Нуусан — хэрэг гарвал доорх мөрийг сэргээгээд ашиглана:
  // mode === "login" && process.env.NODE_ENV === "development";
  const showDevEmail = false;

  async function devEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase) {
      toast.error("Нэвтрэлт одоогоор тохируулагдаагүй байна.");
      return;
    }
    setLoading(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: devEmail,
      password: devPassword,
    });
    if (signInError) {
      setLoading(false);
      toast.error("Имэйл эсвэл нууц үг буруу байна.");
      return;
    }
    setLeaving(true);
    enterSite(next);
  }

  // Товчны «ажиллаж байна» төлөв: хүсэлт явж буй ч, хуудас шилжиж буй ч адил.
  const pending = loading || leaving;

  // Бэлгийн урсгалаас ирсэн бол юуны төлөө нэвтэрч/бүртгүүлж байгаагаа
  // дээд хэсэгт тод хэлнэ — эс бөгөөс «Төлбөр төлөх» / «Бэлгээ авах»
  // дармагц яагаад энд шилжсэн нь ойлгомжгүй байв.
  // - `/gift-cards/<id>`: худалдан авагч — бэлгийн карт авахад нэвтрэлт.
  // - `/gift/<token>`: хүлээн авагч — буцаж ирээд товч дарж оноо нэмнэ
  //   (бүртгүүлмэгц автоматаар орохгүй).
  const giftSubtitle =
    mode === "forgot"
      ? null
      : next.startsWith("/gift-cards/")
        ? mode === "register"
          ? "Бэлгийн карт авахын тулд бүртгүүлнэ үү"
          : "Бэлгийн карт авахын тулд нэвтэрнэ үү"
        : next.startsWith("/gift/")
          ? mode === "register"
            ? "Бүртгүүлсний дараа бэлгийн хуудас руу буцаж, V point-оо дансандаа нэмнэ"
            : "Нэвтэрсний дараа бэлгийн хуудас руу буцаж, V point-оо дансандаа нэмнэ"
          : null;
  const copy = giftSubtitle
    ? { ...COPY[mode], subtitle: giftSubtitle }
    : COPY[mode];
  const mm = Math.floor(verify.secondsLeft / 60);
  const ss = String(verify.secondsLeft % 60).padStart(2, "0");
  // Дугаар руу илгээх код — smsUri дотроос (sms:144773?body=XXXXXX).
  const smsCode = verify.session
    ? (/body=(\d+)/u.exec(verify.session.smsUri)?.[1] ?? "")
    : "";

  const step = isVerified ? 3 : inStep2 ? 2 : 1;

  return (
    <div className="space-y-7 sm:space-y-5">
      {mode !== "login" && (
        <Reveal delay={0}>
          <StepIndicator step={step} />
        </Reveal>
      )}

      {/* SMS хүлээх / нууц код тохируулах дэлгэцүүд өөрийн агуулгаараа
          ойлгомжтой — том гарчгийг зөвхөн эхний алхамд харуулна. */}
      {(mode === "login" || (!inStep2 && !isVerified)) && (
        <Reveal delay={0} className="text-center">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">
            {copy.title}
          </h1>
          <p
            className={cn(
              "mt-1.5 text-sm",
              giftSubtitle
                ? "text-foreground font-medium"
                : "text-muted-foreground",
            )}
          >
            {copy.subtitle}
          </p>
        </Reveal>
      )}

      {devEmailOpen ? null : mode === "login" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            doLogin();
          }}
          className="space-y-6"
        >
          <Reveal delay={60} className="space-y-2">
            <Label className="text-muted-foreground text-sm font-medium">
              Утасны дугаар
            </Label>
            <DigitInput
              length={8}
              joined
              value={phone}
              onChange={setPhone}
              label="Утасны дугаар"
              autoComplete="tel-national"
              autoFocus
              onComplete={() => passcodeRef.current?.focus()}
            />
          </Reveal>

          <Reveal delay={120} className="space-y-2">
            <div className="flex items-end justify-between">
              <Label className="text-muted-foreground text-sm font-medium">
                Нууц код
              </Label>
              <Link
                href="/forgot-password"
                className="text-muted-foreground hover:text-foreground -my-2 px-1 py-2 text-sm transition-colors"
              >
                Мартсан?
              </Link>
            </div>
            <DigitInput
              ref={passcodeRef}
              length={4}
              mask
              value={passcode}
              onChange={setPasscode}
              label="Нууц код"
              onComplete={(code) => doLogin(code)}
            />
          </Reveal>

          <Reveal delay={180}>
            <LoadingButton
              loading={pending}
              type="submit"
              className="bg-cta text-cta-foreground hover:bg-cta/90 h-12 w-full rounded-xl tracking-wide transition-transform active:scale-[0.98]"
              disabled={!validPhone || !validPasscode}
            >
              {copy.cta}
            </LoadingButton>
          </Reveal>
        </form>
      ) : isVerified ? (
        /* Алхам 2 — дугаар баталгаажсан, passcode тохируулна */
        <form onSubmit={submitPasscode} className="space-y-6">
          <div className="animate-fade-up space-y-6">
            <div className="bg-card flex items-center justify-center gap-2 rounded-2xl p-4">
              <p className="font-serif text-lg">
                {phone.replace(/^(\d{4})(\d{4})$/u, "$1 $2")}
              </p>
              <p className="text-success flex items-center gap-1 text-sm font-semibold">
                <CircleCheck className="size-4" aria-hidden /> Баталгаажлаа
              </p>
            </div>

            <div className="space-y-2">
              <Label className="text-muted-foreground text-sm font-medium">
                Шинэ нууц код
              </Label>
              <DigitInput
                length={4}
                mask
                value={passcode}
                onChange={setPasscode}
                label="Шинэ нууц код"
                autoFocus
                onComplete={() => passcode2Ref.current?.focus()}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-muted-foreground text-sm font-medium">
                Нууц код давтах
              </Label>
              <DigitInput
                ref={passcode2Ref}
                length={4}
                mask
                value={passcode2}
                onChange={setPasscode2}
                label="Нууц код давтах"
              />
            </div>

            <LoadingButton
              loading={pending}
              type="submit"
              className="bg-cta text-cta-foreground hover:bg-cta/90 h-12 w-full rounded-xl tracking-wide transition-transform active:scale-[0.98]"
              disabled={!validPasscode || passcode2.length !== 4}
            >
              {copy.cta}
            </LoadingButton>

            {/* Ил гарц: бүртгэл → эхний алхам руу (бүртгэлийн хуудсандаа
                үлдэнэ), сэргээх → нэвтрэх рүү. */}
            <Button
              type="button"
              variant="ghost"
              className="text-muted-foreground hover:text-foreground h-11 w-full rounded-xl text-sm font-normal"
              onClick={() => {
                resetVerification();
                setPasscode("");
                setPasscode2("");
                if (mode === "forgot") router.push(withNext("/login"));
              }}
            >
              {mode === "forgot" ? "Болих — нэвтрэх рүү буцах" : "Болих"}
            </Button>
          </div>
        </form>
      ) : otpCodeStep ? (
        /* Алхам 2 — SMS-ээр ирсэн кодоо оруулна (WeSend) */
        <OtpCodeStep
          phone={phone}
          otp={otp}
          onResend={() => otp.send(phone, intent)}
          onChangePhone={() => otp.reset()}
          title="SMS кодоо оруулна уу"
          // Гарц: дээд талын буцах pill + «Солих» — тусдаа «Болих» илүүц.
          // Тусламж: auth layout-ийн чатын товч (утсанд баруун дээд,
          // desktop-д баруун доод булан).
        />
      ) : waitingStep && verify.session ? (
        /* Алхам 2 — SMS хүлээж байна */
        <div className="animate-fade-up space-y-4 text-center">
          {legacy && (
            /* WeSend энэ дугаарт ажиллаагүй — яагаад өөр арга гарсныг
               toast биш, энд тайлбарлана. */
            <p className="bg-secondary text-muted-foreground rounded-xl px-3 py-2.5 text-sm/relaxed text-balance">
              SMS код илгээх боломжгүй байна. Оронд нь доорх кодыг та өөрөө
              SMS-ээр илгээнэ үү.
            </p>
          )}
          <div className="space-y-2">
            <div className="text-muted-foreground flex items-center justify-center gap-2 text-sm">
              <span className="relative flex size-2">
                <span className="bg-foreground absolute inline-flex size-full animate-ping rounded-full opacity-60" />
                <span className="bg-foreground relative inline-flex size-2 rounded-full" />
              </span>
              SMS хүлээж байна
              <span className="tabular-nums">
                · {mm}:{ss}
              </span>
            </div>
            {/* Үлдсэн хугацаа — тоолуурын дор богино; бүтэн өргөнтэй байхад
                хуваагч шугам шиг харагддаг байв. */}
            <div className="bg-secondary mx-auto h-1 w-24 overflow-hidden rounded-full">
              <div
                className="bg-muted-foreground h-full rounded-full transition-[width] duration-1000 ease-linear"
                style={{
                  width: `${Math.min(100, (verify.secondsLeft / 300) * 100)}%`,
                }}
              />
            </div>
          </div>

          <SmsSendInstruction
            phone={phone}
            shortcode={verify.session.shortcode}
            code={smsCode}
          />

          <Button
            asChild
            className="bg-cta text-cta-foreground hover:bg-cta/90 h-12 w-full rounded-xl tracking-wide transition-transform active:scale-[0.98]"
          >
            <a href={verify.session.smsUri}>
              <MessageSquareText className="size-4" /> SMS илгээх
            </a>
          </Button>

          {/* Гарцууд: таймер дуусахыг хүлээх шаардлагагүй. Хуудаснаас гарах
                нь дээд талын буцах pill — энд дугаар солих. */}
          <div className="flex gap-2.5">
            <Button
              type="button"
              variant="outline"
              className="ring-foreground/15 h-11 flex-1 rounded-xl ring-1"
              onClick={() => verify.reset()}
            >
              Дугаар солих
            </Button>
            <Button
              type="button"
              variant="outline"
              className="ring-foreground/15 h-11 flex-1 rounded-xl ring-1"
              onClick={() => verify.start(phone, intent)}
            >
              <RotateCw className="size-4" /> Дахин илгээх
            </Button>
          </div>
        </div>
      ) : (
        /* Алхам 1 — дугаараа өгч баталгаажуулалт эхлүүлнэ */
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (mode === "register" && !fullName.trim()) {
              setNameError("Нэрээ оруулна уу.");
              document.getElementById("name")?.focus();
              return;
            }
            if (smsOtp) otp.send(phone, intent);
            else verify.start(phone, intent);
          }}
          noValidate
          className="space-y-6"
        >
          {mode === "register" && (
            <Reveal delay={60} className="space-y-2">
              <Label
                htmlFor="name"
                className="text-muted-foreground text-sm font-medium"
              >
                Нэр
              </Label>
              <Input
                {...fieldErrorProps("name", nameError)}
                className={cn(
                  "h-12 rounded-xl px-4",
                  fieldErrorClass(nameError),
                )}
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setNameError(undefined);
                }}
              />
              <FieldError id="name" message={nameError} />
            </Reveal>
          )}
          <Reveal delay={mode === "register" ? 120 : 60} className="space-y-2">
            <Label className="text-muted-foreground text-sm font-medium">
              Утасны дугаар
            </Label>
            <DigitInput
              length={8}
              joined
              value={phone}
              onChange={setPhone}
              label="Утасны дугаар"
              autoComplete="tel-national"
              autoFocus={mode === "forgot"}
            />
          </Reveal>
          <Reveal delay={mode === "register" ? 180 : 120}>
            <LoadingButton
              type="submit"
              className="bg-cta text-cta-foreground hover:bg-cta/90 h-12 w-full rounded-xl tracking-wide transition-transform active:scale-[0.98]"
              loading={
                smsOtp ? otp.stage === "sending" : verify.stage === "starting"
              }
              disabled={!validPhone}
            >
              {smsOtp ? (
                "Код авах"
              ) : verify.stage === "expired" ? (
                <>
                  <RotateCw className="size-4" /> Дахин баталгаажуулах
                </>
              ) : (
                "Дугаар баталгаажуулах"
              )}
            </LoadingButton>
          </Reveal>
        </form>
      )}

      {showDevEmail && (
        <>
          <div className="flex items-center gap-3">
            <Separator className="flex-1" />
            <button
              type="button"
              className="text-muted-foreground hover:text-gold-strong text-xs"
              onClick={() => setDevEmailOpen((v) => !v)}
            >
              {devEmailOpen
                ? "утасны дугаараар нэвтрэх"
                : "имэйлээр нэвтрэх (dev)"}
            </button>
            <Separator className="flex-1" />
          </div>

          {devEmailOpen && (
            <form onSubmit={devEmailLogin} noValidate className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="dev-email">Имэйл</Label>
                <Input
                  id="dev-email"
                  type="email"
                  value={devEmail}
                  onChange={(e) => setDevEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dev-password">Нууц үг</Label>
                <Input
                  id="dev-password"
                  type="password"
                  value={devPassword}
                  onChange={(e) => setDevPassword(e.target.value)}
                />
              </div>
              <Button
                type="submit"
                variant="outline"
                className="w-full"
                disabled={pending || !devEmail.trim() || !devPassword}
              >
                {pending ? "..." : "Имэйлээр нэвтрэх"}
              </Button>
            </form>
          )}
        </>
      )}

      {/* SMS хүлээх/нууц код алхамд өөрийн гарцууд бий — доод линк илүүц. */}
      {(mode === "login" || (!inStep2 && !isVerified)) && (
        <Reveal delay={240}>
          <p className="text-muted-foreground text-center text-sm">
            {mode === "login" ? (
              <>
                Бүртгэлгүй юу?{" "}
                <Link
                  href={withNext("/register")}
                  className="text-foreground underline-offset-4 hover:underline"
                >
                  Бүртгүүлэх
                </Link>
                {/* Зочин «Профайл» / «Миний захиалга» дарахад энд ирдэг —
                    бүртгэлгүй захиалсан хүнд захиалгаа олох зам. */}
                <span className="mt-2 block">
                  Зочноор захиалсан уу?{" "}
                  <Link
                    href="/order/find"
                    className="text-foreground underline-offset-4 hover:underline"
                  >
                    Захиалгаа хайх
                  </Link>
                </span>
              </>
            ) : (
              <>
                {mode === "forgot"
                  ? "Нууц кодоо санасан уу?"
                  : "Бүртгэлтэй юу?"}{" "}
                <Link
                  href={withNext("/login")}
                  className="text-foreground underline-offset-4 hover:underline"
                >
                  Нэвтрэх
                </Link>
              </>
            )}
          </p>
        </Reveal>
      )}
    </div>
  );
}
