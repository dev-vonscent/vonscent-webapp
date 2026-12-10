# WeSend SMS OTP — судалгаа (2026-12)

Бүртгэл / passcode сэргээхэд хэрэглэгч **өөрөө 144773 руу SMS илгээдэг** (verify.mn MO-SMS)
урсгалыг **хэрэглэгчид OTP код очдог** (MT-SMS) болгох судалгаа.
Сонгосон үйлчилгээ: [WeSend](https://wesend.mn) — бүх оператортой гэрээтэй тул бидэнд
тусдаа gateway гэрээ хэрэггүй.

## 1. Одоогийн байдал

- Бүртгэл зөвхөн утсаар: `PhoneAuthForm` → `api/auth/verify-mn/{start,status,callback}` →
  `api/auth/phone/register` (эсвэл `reset`). Имэйл/Resend бүртгэлд оролцдоггүй
  (Resend зөвхөн бэлгийн карт, захиалгын имэйл).
- Supabase хэрэглэгч нь зохиомол имэйлтэй (`phoneEmail(phone)`), нууц үг = HMAC(passcode, pepper).
- Баталгаажсан сесс `verify_mn_sessions` хүснэгтэд (0028b); `consumeVerifiedSession()`
  нэг удаа атомаар claim хийнэ (`src/lib/auth/phone.ts`).
- Утасны баталгаажуулалт бас ашиглагддаг газар: захиалга хайх (`order-lookup`),
  профайлд утас солих (`phone-verify.tsx`).

## 2. WeSend Verify API

| | |
|---|---|
| Base URL | `https://api.wesend.mn` |
| Auth | `Authorization: Bearer $WESEND_API_KEY` (live `ws_…`, sandbox `ws_test_…`) |
| SDK | `@wesend/node` (Node ≥ 20, ESM/CJS), [GitHub](https://github.com/ShopMN/wesend-npm) |
| Илгээгч | 157010 (6 оронтой, операторт бүртгэлтэй); ONDO болон бусад оператор руу 72727010 |
| Status page | <https://status.shop.mn> |
| Оператор | Mobicom (+KAOS), Unitel (+Toki), Skytel, G-Mobile, ONDO, Lime |

### Endpoint

- `POST /v1/verify` — `{ to, brand?, code_length? (4–8, default 6), code_type?, ttl? (60–600с, default 300), locale?, fallback_email? }`
  → `{ id, status: "pending", channel, to, sandbox, expires_at, credits, balance }`.
  Дахин дуудвал **шинэ код** гарч, өмнөх pending код хүчингүй (`canceled`) болно.
- `POST /v1/verify/{id}/check` — `{ code }` → `{ id, status: "approved", … }`.
- `GET /v1/verify/{id}` — `pending | approved | expired | failed | canceled`.
- SDK: `wesend.verify.create(params)`, `.check(id, { code })`, `.get(id)`.

Код үүсгэх, хадгалах, шалгахыг WeSend хийнэ — бидэнд код хадгалах хүснэгт хэрэггүй.

### Алдаа (verify-д хамаатай)

| HTTP | code | Утга |
|---|---|---|
| 422 | `invalid_code` | Буруу код, `attempts_remaining` |
| 429 | `max_attempts_reached` | Нэг кодонд 5 буруу / нэг хүлээн авагчид 24ц-т 10 буруу |
| 410 | `verification_expired` | Хугацаа дууссан эсвэл шинэ кодоор хүчингүй |
| 400 | `invalid_request` | Аль хэдийн approved |
| 429 | `recipient_rate_limited` | Нэг дугаар руу хэт олон (кредит хасахгүй) |
| 429 | `rate_limited` | Project-ийн хурдны хязгаар, `Retry-After` |
| 402 | `insufficient_credits` / `subscription_required` | Кредит дууссан / (суурь хураамжийн үеийн алдаа — WeSend: цаашид гарахгүй) |
| 403 | `trial_recipient` | Trial үед зөвхөн эзэмшигчийн дугаар руу |
| 422 | `unsupported_number` | Суурин, гадаад дугаар |
| 502 | `provider_failed` | Оператор хүлээж аваагүй, кредит буцна |

Алдааны формат: `{ "error": { "code", "message", "request_id", … } }`; `X-Request-Id` header.

### Хязгаар

- Project: POST 20/с (burst 40), GET 10/с.
- Нэг хүлээн авагч: 10 минутад 5 (max 20), 24 цагт 20 (max 80) — dashboard → Тохиргоо → Илгээлт.
- 24 цагт 5 мессеж контентоор татгалзвал `403 sending_paused` — **гэхдээ verify код илгээгдсээр байна**.

### Sandbox

- Код үргэлж тэг: `000000` (6 оронтой). Буруу код, оролдлого, хугацааны дүрэм live-тэй адил.
- Кредит хасахгүй, `sandbox: true`. 24 цагт 1000 хүртэл. Live руу шилжихэд зөвхөн key солино.
- `99000001` → `provider_failed` (fallback тест).

### Үнэ

- 1 кредит = 1₮, 365 хоног хүчинтэй. SMS 1 хэсэг = 80₮ (жишээ утга — `GET /v1/pricing`-ээр шалга).
- **Баярын өдөр ×2** (шинэ жил 12/31–1/1, цагаан сар) → 160₮.
- Verify SMS нь `{brand}: ` угтвартай; brand кирилл бол бүх SMS Unicode (65 тэмдэгт/хэсэг) →
  **brand-ийг латинаар** (`Vonscent`) өг.
- Одоо (MO) 150₮-ийг хэрэглэгч төлдөг; шинэ урсгалд SMS бүрийг **бид** төлнө.

### Webhook

- Verify-ийн event **байхгүй**. Байгаа нь: `balance.low`, `balance.empty`, `credits.expiring`, `domain.*`.
- Гарын үсэг: `WeSend-Signature: t=…,v1=…` = HMAC-SHA256(`t.rawBody`, `whsec_…`), 5 мин freshness, `timingSafeEqual`.
- Retry: 1м, 5м, 30м, 2ц, 6ц, 12ц (нийт 7). Event `id`-аар давхардлаас сэргийл.

### Хэрэгжүүлэхэд анхаарах

- `verify.create` / `check` **idempotency key авдаггүй** — сүлжээний алдаа/5xx дээр автоматаар
  бүү retry (дахин илгээвэл өмнөх код хүчингүй болно). SDK-д эдгээрийг аль хэдийн retry хийдэггүй.
- Key зөвхөн server талд. IP allowlist нь Vercel-ийн тогтворгүй IP-тэй тул бараг хэрэглэх боломжгүй.
- WeSend нэг дугаарын давтамжийг хязгаарладаг ч олон дугаар руу илгээх (SMS pumping)-ээс
  хамгаалахын тулд **IP-ээр өөрсдөө** хязгаарла.
- `balance.empty` болбол бүртгэл зогсоно → `balance.low` webhook заавал холбо.

## 3. Найдвартай байдал

**Эерэг**
- Ажиллуулагч: «Дижитал Шоп Дот Мн» ХХК (Shop.mn баг), Галакси Тауэр 4005 тоот, Хан-Уул; утас 7070-7010.
  Монголын хуулиар зохицуулагдана.
- Албан ёсны SDK нээлттэй (ShopMN GitHub), docs чанартай (алдааны код, idempotency, webhook signature).
- Хэд хэдэн монгол хөгжүүлэгчийн төсөл ашиглаж байна; Datacom.mn сайтад Shop.mn-тэй хамт дурдагдсан.

**Эрсдэл**
- Шинэ үйлчилгээ бололтой (нөхцөл сүүлд 2026.10.14-нд шинэчлэгдсэн), урт түүх харагдахгүй.
- SLA байхгүй; алдаанд хариуцлага нь зөвхөн кредит буцаалт.
- Регистрийн дугаар нийтлээгүй; «бүх оператортой гэрээтэй» гэдгийг бие даан батлаагүй.
- Зөрчил гэж үзвэл аккаунтыг мэдэгдэлгүй хааж, үлдэгдэл кредитийг хүчингүй болгож болно.

**Дүгнэлт:** OTP-д ашиглахад тохиромжтой, гэхдээ ганц хамаарал болгохгүй.

## 4. Хэрэгжүүлэх төлөвлөгөө (≈1–1.5 өдөр)

1. **Migration (expand only):** `verify_mn_sessions`-д nullable `provider text` ('verify_mn' | 'wesend');
   `insert into feature_flags (key) values ('sms_otp') on conflict do nothing;`
   + `FEATURE_FLAGS`-д бүртгэх.
2. **`src/lib/wesend.ts`** (server-only): `startVerify(phone)` → WeSend `id`-г `session_id` болгон
   `PENDING` мөр үүсгэнэ; `checkVerify(id, code)` → approved бол `VERIFIED`.
3. **Route:** `POST /api/auth/otp/send`, `POST /api/auth/otp/check` — Zod, IP rate limit,
   `isFeatureEnabled("sms_otp")` хаалттай бол 404. `consumeVerifiedSession` өөрчлөгдөхгүй тул
   `phone/register`, `phone/reset` хэвээр ажиллана.
4. **UI:** `PhoneAuthForm` — `useFeatureFlag("sms_otp")` асаалттай бол 6 оронтой код оруулах талбар
   + «Дахин илгээх» (60с таймер); хаалттай бол одоогийн `SmsSendInstruction`.
5. **Webhook:** `/api/wesend/webhook` (HMAC шалгалттай) — `balance.low` / `balance.empty` → админд мэдэгдэл.
6. **Env:** `WESEND_API_KEY` (dev = sandbox `ws_test_…`, prod = live), `WESEND_WEBHOOK_SECRET`.
7. **Тест:** unit (wesend client mock), e2e (sandbox код `000000`).

### Fallback

verify.mn MO урсгалыг устгахгүй — `sms_otp` тугийг унтраавал хуучин урсгал сэргэнэ.
Тогтворжсоны дараа л verify.mn кодыг тусдаа PR-аар устгана.

### Prod-оос өмнө

- Mobicom, Unitel, Skytel, G-Mobile, ONDO-ийн бодит дугаар руу код илгээж хүрэх хугацааг шалгах.
- Кредит урьдчилан цэнэглэх, `balance.low` threshold тохируулах.
- Хуучин хэрэглэгчид **нөлөөлөхгүй** — нэвтрэлт (утас + passcode) өөрчлөгдөхгүй.

### Нээлттэй асуулт

- Захиалга хайх, профайлд утас солих урсгалыг хамт шилжүүлэх үү?

## Эх сурвалж

- https://wesend.mn/docs (authentication, sandbox, sdk, sms, verify, limits, errors, balance, webhooks)
- https://wesend.mn/terms
- https://github.com/ShopMN/wesend-npm
