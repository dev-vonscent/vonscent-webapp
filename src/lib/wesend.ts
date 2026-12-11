import "server-only";

import { createHmac, timingSafeEqual } from "crypto";

/**
 * WeSend (https://wesend.mn/docs) — Монголын SMS/имэйл gateway. Verify (OTP):
 * код үүсгэх, хадгалах, шалгахыг WeSend хийдэг тул манайд код хадгалах хүснэгт
 * байхгүй (docs/planning/sms-otp-wesend-plan.md). Contacts: маркетинг SMS-ийн
 * жагсаалт (`src/lib/wesend-contacts.ts`, туг `sms_marketing`).
 *
 * Албан ёсны SDK (`@wesend/node`)-г зориуд ашиглаагүй: verify дээр retry
 * хийх ёсгүй (доор), энэ нимгэн клиент verify-mn.ts-тэй ижил загвартай бөгөөд
 * fetch-ийг mock хийхэд хялбар.
 *
 * АНХААР: `POST /v1/verify` ба `/check` нь Idempotency-Key АВДАГГҮЙ. Create-ийг
 * дахин дуудвал өмнөх код хүчингүй болно — сүлжээ/5xx дээр автоматаар бүү
 * давт; хэрэглэгч «Дахин илгээх»-ээр өөрөө шийднэ.
 */

const WESEND_BASE = "https://api.wesend.mn/v1";
/** Vercel function-ийг гацаахгүй. WeSend-ийн SDK-ийн өгөгдмөл 30с — бидэнд урт. */
const TIMEOUT_MS = 15_000;

export type WeSendVerifyStatus =
  | "pending"
  | "approved"
  | "expired"
  | "failed"
  | "canceled";

export interface WeSendVerification {
  id: string;
  status: WeSendVerifyStatus;
  channel: "sms" | "email";
  to: string;
  sandbox: boolean;
  expires_at: string;
  /** Зөвхөн create-ийн хариунд. */
  credits?: number;
  balance?: number;
}

export interface CreateVerifyParams {
  /** 8 оронтой монгол гар утасны дугаар. */
  to: string;
  /** SMS-ийн эхэнд «{brand}:» — ≤ 20 тэмдэгт, латин. */
  brand: string;
  code_length: number;
  code_type?: "digits" | "letters" | "alphanumeric";
  /** Секунд, 60–600. */
  ttl: number;
  locale?: "mn" | "en";
}

/**
 * WeSend-ийн алдаа. `code` нь WeSend-ийн `error.code` (жишээ: `invalid_code`),
 * эсвэл манай: `network_error` (fetch унасан/timeout), `bad_response`.
 */
export class WeSendError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** `error` объектын бусад талбар (attempts_remaining, balance …). */
    readonly details: Record<string, unknown> = {},
    readonly requestId: string | null = null,
    /** 429-ийн `Retry-After` (секунд). */
    readonly retryAfter: number | null = null,
  ) {
    super(message);
    this.name = "WeSendError";
  }
}

function apiKey(): string {
  return process.env.WESEND_API_KEY?.trim() ?? "";
}

/** Sandbox key (`ws_test_`): код үргэлж тэг, SMS үнэндээ явахгүй. */
export function isWeSendSandbox(): boolean {
  return apiKey().startsWith("ws_test_");
}

/**
 * Key тавигдсан, мөн production-д sandbox key БИШ. Prod-д sandbox key орвол
 * хэн ч «000000»-аар дурын дугаар баталгаажуулна — тиймээс тэр үед
 * тохируулагдаагүйтэй адил (verify.mn fallback) гэж үзнэ.
 */
export function isWeSendConfigured(): boolean {
  if (!apiKey()) return false;
  if (process.env.VERCEL_ENV === "production" && isWeSendSandbox()) {
    return false;
  }
  return true;
}

/** Хэрэглэгчид/лог руу утсыг бүтнээр нь гаргахгүй: 9911••33. */
export function maskPhone(phone: string): string {
  return phone.length === 8 ? `${phone.slice(0, 4)}••${phone.slice(6)}` : "••";
}

async function request<T>(
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {},
): Promise<T> {
  const key = apiKey();
  if (!key) {
    throw new WeSendError(0, "not_configured", "WESEND_API_KEY is not set");
  }

  let res: Response;
  try {
    res = await fetch(`${WESEND_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...extraHeaders,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    throw new WeSendError(
      0,
      "network_error",
      `WeSend ${method} ${path} failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const requestId = res.headers.get("x-request-id");
  const json = (await res.json().catch(() => null)) as unknown;

  if (!res.ok) {
    const err =
      json && typeof json === "object" && "error" in json
        ? ((json as { error: Record<string, unknown> }).error ?? {})
        : {};
    const { code, message, request_id, ...details } = err as {
      code?: unknown;
      message?: unknown;
      request_id?: unknown;
    } & Record<string, unknown>;
    const retryAfterHeader = Number(res.headers.get("retry-after"));
    throw new WeSendError(
      res.status,
      typeof code === "string" ? code : res.status >= 500 ? "server_error" : "unknown",
      // Key-г хэзээ ч мессежид оруулахгүй — зөвхөн WeSend-ийн тайлбар.
      typeof message === "string" ? message : `WeSend ${res.status}`,
      details,
      typeof request_id === "string" ? request_id : requestId,
      Number.isFinite(retryAfterHeader) && retryAfterHeader > 0
        ? retryAfterHeader
        : null,
    );
  }

  if (!json || typeof json !== "object") {
    throw new WeSendError(res.status, "bad_response", "WeSend: empty body");
  }
  return json as T;
}

/** Код илгээнэ. Тухайн дугаарын өмнөх pending код `canceled` болно. */
export function createVerify(
  params: CreateVerifyParams,
): Promise<WeSendVerification> {
  return request<WeSendVerification>("POST", "/verify", params);
}

/** Код шалгана. Зөв бол `status: "approved"`, буруу бол WeSendError. */
export function checkVerify(
  id: string,
  code: string,
): Promise<WeSendVerification> {
  return request<WeSendVerification>(
    "POST",
    `/verify/${encodeURIComponent(id)}/check`,
    { code },
  );
}

export function getVerify(id: string): Promise<WeSendVerification> {
  return request<WeSendVerification>(
    "GET",
    `/verify/${encodeURIComponent(id)}`,
  );
}

// ─── SMS (https://wesend.mn/docs/sms) ───────────────────────────────────────

export interface WeSendSms {
  id: string;
  status: string;
  to: string;
  parts: number;
  credits: number;
  rate_multiplier: number;
  encoding: "latin" | "unicode";
  sandbox: boolean;
}

/**
 * Нэг SMS. Текстийг яг өгсөн хэвээр илгээнэ (brand угтвар автоматаар
 * НЭМЭГДЭХГҮЙ — «Vonscent:»-ийг текстэд өөрөө бич). Mobicom 2+ хэсэгтэй SMS
 * хүргэдэггүй тул латин 155 тэмдэгтээс бүү хэтрүүл.
 *
 * `idempotencyKey`: ижил түлхүүрээр дахин дуудвал шинээр илгээхгүй, анхны
 * хариуг (алдаа байсан бол алдааг) буцаана — дахин оролдохдоо шинэ түлхүүр.
 */
export function sendSms(
  params: { to: string; text: string },
  idempotencyKey: string,
): Promise<WeSendSms> {
  return request<WeSendSms>("POST", "/sms", params, {
    "Idempotency-Key": idempotencyKey,
  });
}

// ─── Balance / pricing (https://wesend.mn/docs/balance) ─────────────────────

export interface WeSendBalance {
  /** Идэвхтэй кредит (1 кредит = 1₮). */
  balance: number;
  /** Хамгийн ойр дуусах кредит (365 хоног хүчинтэй). */
  next_expiry: { credits: number; expires_at: string } | null;
  unlimited: boolean;
}

export interface WeSendHoliday {
  name: string;
  /** УБ-ын огноо, хоёр тал нь орно. */
  starts_on: string;
  ends_on: string;
  rate_multiplier: number;
}

export interface WeSendPricing {
  sms: { credits_per_part: number; rate_multiplier: number };
  holidays: WeSendHoliday[];
}

export function getBalance(): Promise<WeSendBalance> {
  return request<WeSendBalance>("GET", "/balance");
}

export function getPricing(): Promise<WeSendPricing> {
  return request<WeSendPricing>("GET", "/pricing");
}

// ─── Contacts (https://wesend.mn/docs/contacts) ─────────────────────────────

/**
 * Харилцагчийн upsert. `external_id` → `phone` → `email` дарааллаар тааруулна.
 * Илгээгээгүй талбар өөрчлөгдөхгүй, `null` нь цэвэрлэнэ.
 *
 * `marketing.sms`: `false` = татгалзсан (WeSend хэзээ ч сурталчилгаа явуулахгүй),
 * `true` = зөвшөөрсөн (манай тавьсан татгалзлыг цуцална). Огт илгээхгүй бол
 * `unknown` хэвээр — WeSend татгалзах хүртэл сурталчилгаа явуулна.
 */
export interface WeSendContactInput {
  external_id: string;
  phone: string;
  name?: string | null;
  marketing?: { sms: boolean };
}

export interface WeSendContact {
  id: string;
  external_id: string | null;
  phone: string | null;
  marketing: { sms: string; email: string };
  sandbox: boolean;
  created: boolean;
}

export interface WeSendBulkContactsResult {
  created: number;
  updated: number;
  results: { id?: string; created?: boolean }[];
}

/** Нэг bulk дуудлагын дээд хэмжээ. */
export const WESEND_CONTACTS_BULK_MAX = 1000;

export function upsertContact(
  contact: WeSendContactInput,
): Promise<WeSendContact> {
  return request<WeSendContact>("POST", "/contacts", contact);
}

/** ≤ 1000 мөр. Алдаатай мөр бусдыгаа зогсоохгүй (мөр бүр тусдаа үр дүнтэй). */
export function bulkUpsertContacts(
  contacts: WeSendContactInput[],
): Promise<WeSendBulkContactsResult> {
  if (contacts.length > WESEND_CONTACTS_BULK_MAX) {
    throw new RangeError(
      `bulkUpsertContacts: ${contacts.length} > ${WESEND_CONTACTS_BULK_MAX}`,
    );
  }
  return request<WeSendBulkContactsResult>("POST", "/contacts/bulk", {
    contacts,
  });
}

/** `invalid_code`-ийн үлдсэн оролдлого — талбар шууд эсвэл `data` дотор ирж болно. */
export function attemptsRemaining(err: WeSendError): number | null {
  const direct = err.details.attempts_remaining;
  const nested = (err.details.data as Record<string, unknown> | undefined)
    ?.attempts_remaining;
  const n = typeof direct === "number" ? direct : nested;
  return typeof n === "number" ? n : null;
}

// ─── Webhook ────────────────────────────────────────────────────────────────

/** Хугацаа хэтэрсэн гарын үсгийг (replay) татгалзах хязгаар. */
const WEBHOOK_TOLERANCE_SEC = 5 * 60;

/**
 * `WeSend-Signature: t=<unix sec>,v1=<hex>` — v1 = HMAC-SHA256(secret,
 * `${t}.${rawBody}`). Raw body-г parse хийхээс ӨМНӨ шалгана.
 */
export function verifyWebhookSignature(
  rawBody: string,
  header: string | null,
  secret: string,
  nowSec: number = Math.floor(Date.now() / 1000),
): boolean {
  if (!header || !secret) return false;
  const parts = new Map(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()] as const;
    }),
  );
  const t = Number(parts.get("t"));
  const v1 = parts.get("v1");
  if (!Number.isFinite(t) || !v1) return false;
  if (Math.abs(nowSec - t) > WEBHOOK_TOLERANCE_SEC) return false;

  const expected = createHmac("sha256", secret)
    .update(`${t}.${rawBody}`)
    .digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(v1, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface WeSendWebhookEvent {
  id: string;
  type: string;
  createdAt: string;
  projectId: string;
  data: Record<string, unknown>;
}
