"use client";

import * as React from "react";
import { SMS_OTP } from "@/lib/constants";
import { toast } from "@/lib/toast";

/**
 * WeSend SMS OTP-ийн клиент урсгал (туг `sms_otp`): код илгээх → 6 оронтой
 * кодоо оруулах → VERIFIED. verify.mn-ээс ялгаатай нь polling байхгүй.
 *
 * `fallback` = WeSend-ийн талын асуудал (кредит дууссан, дэмжигдээгүй дугаар
 * г.м.) — дуудагч нь verify.mn (`useVerifyMn`) урсгалыг санал болгоно.
 */

export type OtpIntent = "register" | "reset" | "change_passcode";

export type OtpStage =
  | "idle"
  | "sending"
  | "code"
  | "checking"
  | "verified"
  | "fallback";

const SEND_ERRORS: Record<string, string> = {
  ALREADY_REGISTERED: "Бүртгэлтэй дугаар байна. Нэвтэрнэ үү.",
  NOT_REGISTERED: "Энэ дугаар бүртгэлгүй байна. Эхлээд бүртгүүлнэ үү.",
  UNAUTHORIZED: "Дахин нэвтэрнэ үү.",
  INVALID_PHONE: "Утасны дугаар буруу байна.",
};

export function useSmsOtp(onVerified?: (sessionId: string) => void) {
  const [stage, setStage] = React.useState<OtpStage>("idle");
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [resendIn, setResendIn] = React.useState(0);
  const [code, setCodeState] = React.useState("");
  /**
   * Кодын шалгалтын алдаа — талбарын доор inline харуулна (toast биш): гар
   * нээлттэй мобайлд toast талбараас хол, нүднүүд «чимээгүй» цэвэрлэгддэг
   * мэт санагддаг байв. Хэрэглэгч дахин бичиж эхлэхэд арилна.
   */
  const [error, setError] = React.useState<string | null>(null);
  const setCode = React.useCallback((value: string) => {
    setCodeState(value);
    if (value) setError(null);
  }, []);
  const onVerifiedRef = React.useRef(onVerified);
  React.useEffect(() => {
    onVerifiedRef.current = onVerified;
  }, [onVerified]);

  const reset = React.useCallback(() => {
    setStage("idle");
    setSessionId(null);
    setCodeState("");
    setError(null);
    setResendIn(0);
  }, []);

  // «Дахин илгээх»-ийн тоолуур — зөвхөн браузер дээр (ISR тогтмол байх).
  React.useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => Math.max(0, s - 1)), 1_000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const send = React.useCallback(
    async (phone: string | undefined, intent: OtpIntent) => {
      // Дахин илгээхэд кодын алхамдаа үлдэнэ (дугаар солих биш).
      const prev = stage === "code" ? "code" : "idle";
      setStage("sending");
      try {
        const res = await fetch("/api/auth/otp/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone, intent }),
        });
        const body = (await res.json().catch(() => null)) as {
          sessionId?: string;
          resendAfterSec?: number;
          retryAfter?: number;
          error?: string;
          message?: string;
        } | null;

        if (res.ok && body?.sessionId) {
          setSessionId(body.sessionId);
          setCodeState("");
          setError(null);
          setResendIn(body.resendAfterSec ?? SMS_OTP.resendCooldownSec);
          setStage("code");
          return;
        }
        // Туг хаагдсан (404) эсвэл WeSend-ийн асуудал — verify.mn руу.
        if (
          body?.error === "OTP_UNAVAILABLE" ||
          (res.status === 404 && body?.error === "NOT_FOUND")
        ) {
          setStage("fallback");
          return;
        }
        if (body?.error === "COOLDOWN" && body.retryAfter) {
          setResendIn(body.retryAfter);
        }
        toast.error(
          SEND_ERRORS[body?.error ?? ""] ??
            body?.message ??
            "Код илгээж чадсангүй. Дахин оролдоно уу.",
        );
        setStage(prev);
      } catch {
        toast.error("Сүлжээний алдаа гарлаа. Дахин оролдоно уу.");
        setStage(prev);
      }
    },
    [stage],
  );

  const check = React.useCallback(
    async (value: string) => {
      if (!sessionId || stage === "checking") return;
      setStage("checking");
      setError(null);
      try {
        const res = await fetch("/api/auth/otp/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId, code: value }),
        });
        if (res.ok) {
          setStage("verified");
          onVerifiedRef.current?.(sessionId);
          return;
        }
        const body = (await res.json().catch(() => null)) as {
          error?: string;
          attemptsRemaining?: number;
          message?: string;
        } | null;
        setCodeState("");
        switch (body?.error) {
          case "WRONG_CODE":
            setError(
              `Код буруу байна.${
                body.attemptsRemaining != null
                  ? ` ${body.attemptsRemaining} оролдлого үлдсэн.`
                  : ""
              }`,
            );
            break;
          case "EXPIRED":
          case "NOT_FOUND":
            setError("Кодын хугацаа дууссан. Шинэ код авна уу.");
            setResendIn(0);
            break;
          case "TOO_MANY_ATTEMPTS":
            setError("Хэт олон буруу оролдлого. Шинэ код авна уу.");
            setResendIn(0);
            break;
          default:
            setError(body?.message ?? "Алдаа гарлаа. Дахин оролдоно уу.");
        }
        setStage("code");
      } catch {
        setCodeState("");
        setError("Сүлжээний алдаа гарлаа. Дахин оролдоно уу.");
        setStage("code");
      }
    },
    [sessionId, stage],
  );

  return {
    stage,
    sessionId,
    resendIn,
    code,
    setCode,
    error,
    send,
    check,
    reset,
  };
}

export type SmsOtp = ReturnType<typeof useSmsOtp>;
