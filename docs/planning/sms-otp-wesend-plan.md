# SMS OTP (WeSend): хэрэгжүүлэх төлөвлөгөө

> Төлөв: **1-р үе хэрэгжсэн** (`feat/sms-otp-wesend`, 2026-12-01) — WeSend-ийн хариу
> (§10) болон dev дээрх sandbox туршилтыг хүлээж байна. Судалгаа: [`analysis/wesend-sms-otp.md`](../analysis/wesend-sms-otp.md).
> Эх сурвалж: https://wesend.mn/docs (2026-12-01-нд дахин шалгасан; доорх §9).

## 1. Зорилго ба хүрээ

Одоо хэрэглэгч **өөрөө** 144773 руу SMS илгээж (verify.mn MO-SMS) дугаараа баталгаажуулдаг.
Үүнийг **бид хэрэглэгч рүү 6 оронтой код илгээдэг** (WeSend Verify, MT-SMS) урсгалаар солино.

**1-р үе (энэ төлөвлөгөө):**

| Урсгал | Одоо | Шинэ (`sms_otp` асаалттай) |
|---|---|---|
| Бүртгүүлэх `/register` | verify.mn MO | WeSend код |
| Нууц код сэргээх `/forgot-password` | verify.mn MO | WeSend код |
| Нууц код солих (Профайл → `PasscodeDialog`) | Одоогийн код + шинэ код, SMS байхгүй | WeSend код + шинэ код (§5.4) |

**1-р үед өөрчлөгдөхгүй:**
- Нэвтрэх (утас + 4 оронтой passcode): SMS огт оролцдоггүй.
- Профайлд утас баталгаажуулах/солих (`PhoneVerify`): verify.mn-ээр үлдэнэ (2-р үе).
- Захиалга хайх (`order-lookup`): SMS ашигладаггүй, хөндөхгүй.

**2-р үе (дараа):** профайлын утас солих урсгалыг шилжүүлэх; захиалгын төлөв, хүргэлтийн
мэдэгдэл г.м. энгийн SMS (`POST /v1/sms`, Idempotency-Key-тэй). Энэ үед WeSend клиентийг
өргөтгөхөөр 1-р үеийн бүтцийг зохионо (§4.1).

## 2. Fallback зарчим: verify.mn-ийг устгахгүй

WeSend шинэ үйлчилгээ (SLA байхгүй, нөхцөл 2026.10.14-нд шинэчлэгдсэн) тул verify.mn
бүтнээрээ ажиллах чадвартай хэвээр үлдэнэ. Хоёр түвшний буцаалт:

1. **Гараар (бүхэлд нь):** Админ → Feature flag → `sms_otp`-г унтраавал бүх урсгал шууд
   verify.mn MO руу буцна. Код deploy хийх шаардлагагүй. Тугийн кэш `revalidateTag`-аар
   шууд цэвэрлэгддэг.
2. **Автоматаар (нэг хүсэлтэд):** WeSend-ийн «манай талын биш» алдаа гарвал
   (`provider_failed`, `insufficient_credits`, `subscription_required`, `unsupported_number`,
   `server_error`, timeout/сүлжээ) `/api/auth/otp/send` нь `{ error: "OTP_UNAVAILABLE",
   fallback: "verify_mn" }` буцаана. Клиент мэдэгдэл (toast) гаргаад одоогийн
   `useVerifyMn` урсгалыг (`SmsSendInstruction`) **автоматаар** эхлүүлнэ (товч дарах
   шаардлагагүй); нууц код солих dialog нь одоогийн кодын форм руу шилжинэ. Ингэснээр
   кредит дуусах, оператор түр унах үед бүртгэл зогсохгүй.
   - `unsupported_number`: WeSend зөвхөн Mobicom/Unitel/Skytel/G-Mobile/ONDO/Lime-ийн
     тодорхой угтвартай дугаарт илгээнэ. Бусад нь verify.mn-ээр (хэрэглэгч өөрөө илгээх) явна.
   - Хэрэглэгчийн буруугаас болсон алдаа (`invalid_code`, `max_attempts_reached`,
     `recipient_rate_limited`) fallback-ийг **санал болгохгүй** (эс бөгөөс хязгаарыг тойрох зам болно).

`VERIFY_MN_API_KEY` prod дээр тохируулагдсан хэвээр байх ёстой. verify.mn-ийн кодыг
устгах нь WeSend тогтворжсоны дараа (≥ 1–2 сар) тусдаа PR.

## 3. Хуучин хэрэглэгчдэд үзүүлэх нөлөө

| Хэсэг | Нөлөө | Тайлбар |
|---|---|---|
| Нэвтрэлт | **Байхгүй** | `phone/login` хөндөгдөхгүй. Supabase хэрэглэгч, зохиомол имэйл (`phoneEmail`), HMAC(passcode, pepper) нууц үг хэвээр. |
| Бүртгэлтэй дансууд | **Байхгүй** | `profiles.phone`, `phone_verified` өөрчлөгдөхгүй. Дахин баталгаажуулах шаардлагагүй. |
| Нууц код сэргээх | Урсгал л өөрчлөгдөнө | Дуусах үр дүн нь адил (`phone/reset` → шинэ passcode, `phone_login_attempts` цэвэрлэгдэнэ). |
| Нууц код солих | UX өөрчлөгдөнө | Одоогийн кодыг асуухын оронд SMS код (§5.4). Асаалттай үед ч хуучин `{current, next}` body-г API хүлээн авсаар байна (кэшлэгдсэн хуучин JS). |
| Туг асаах мөчид хүлээгдэж буй verify.mn сесс | **Байхгүй** | `verify-mn/{start,status,callback}` route-ууд хэвээр. Хуучин JS-тэй таб урсгалаа дуусгана. |
| Profile-ийн утас баталгаажуулалт | **Байхгүй** | 1-р үед verify.mn хэвээр. |
| Дэмжигдээгүй угтвартай дугаар | Fallback | §2.2 — verify.mn-ээр үргэлжилнэ. |
| Хуучин `verify_mn_sessions` мөрүүд | **Байхгүй** | Шинэ багана nullable; хуучин мөр `provider is null` = verify.mn. |
| Зардал | **Шинэ** | Одоо SMS-ийн 150₮-ийг хэрэглэгч төлдөг; шинэ урсгалд код бүрийн 80₮ (баярын өдөр 160₮) **бид** төлнө. §7. |
| Vercel CDN request | Буурна | Шинэ урсгалд 3 сек тутмын `status` polling байхгүй. |

Дүгнэлт: хуучин хэрэглэгчдийн нэвтрэлт, өгөгдөлд нөлөө **байхгүй**; зөвхөн бүртгэл/сэргээх/
солих үеийн баталгаажуулах арга өөрчлөгдөнө.

## 4. Архитектур

```
PhoneAuthForm / PasscodeDialog
  └─ useSmsOtp()  ── POST /api/auth/otp/send  ─┐
                  ── POST /api/auth/otp/check ─┤→ src/lib/sms-otp/wesend.ts → api.wesend.mn
                                               └→ verify_mn_sessions (provider='wesend', status VERIFIED)
  └─ POST /api/auth/phone/{register,reset,change-passcode} { sessionId, ... }
        └─ consumeVerifiedSession(sessionId, { intent })   ← хоёр provider-т адил
```

Гол санаа: **WeSend баталгаажуулалт ч эцэст нь `verify_mn_sessions`-д VERIFIED мөр болно.**
Тэгэхээр `consumeVerifiedSession`, `phone/register`, `phone/reset` бараг хөндөгдөхгүй.

### 4.1 Файлууд

| Файл | Төрөл | Агуулга |
|---|---|---|
| `supabase/migrations/0205_sms_otp.sql` | шинэ | §4.2 |
| `src/lib/wesend.ts` | шинэ, `server-only` | Нимгэн fetch клиент: `createVerify`, `checkVerify`, `getBalance`, `WeSendError` (code, status, retryAfter, requestId). 2-р үед `sendSms` нэмнэ. SDK-г (`@wesend/node`) ашиглахгүй: verify-mn.ts-тэй ижил загвар, mock хийхэд хялбар, verify дээр retry логик бидэнд хэрэггүй. |
| `src/lib/sms-otp.ts` | шинэ, `server-only` | `startOtp(phone, { intent, userId })` → WeSend create + мөр insert; `checkOtp(sessionId, code)` → WeSend check + VERIFIED. WeSend алдааг манай кодууд руу хөрвүүлнэ (§5.2). |
| `src/lib/wesend.test.ts`, `src/lib/sms-otp.test.ts` | шинэ | fetch mock (verify-mn.test.ts-ийн загвар) |
| `src/app/api/auth/otp/send/route.ts` | шинэ | §5.1 |
| `src/app/api/auth/otp/check/route.ts` | шинэ | §5.2 |
| `src/app/api/wesend/webhook/route.ts` | шинэ | §6 |
| `src/features/auth/use-sms-otp.ts` | шинэ, client | send/check/resend төлөв, 60с cooldown, `expiresAt` тоолуур |
| `src/features/auth/components/otp-code-step.tsx` | шинэ | 6 оронтой `DigitInput` (`autoComplete="one-time-code"`), «Дахин илгээх (0:59)», «Дугаар солих», fallback товч |
| `src/features/auth/components/phone-auth-form.tsx` | засвар | `useFeatureFlag("sms_otp")` → алхам 2 нь `OtpCodeStep`, эс бөгөөс одоогийн SMS хүлээх дэлгэц. `sessionId`-г аль урсгалаас ирснээс үл хамааран нэг state-д. |
| `src/features/account/components/passcode-dialog.tsx` | засвар | §5.4 |
| `src/app/api/auth/phone/change-passcode/route.ts` | засвар | `{ sessionId, next }` хувилбар нэмэх (§5.4) |
| `src/lib/auth/phone.ts` | засвар | `consumeVerifiedSession(sessionId, opts?: { intent?, phone? })` — intent/утас таарахыг шалгана (сонголттой, хуучин дуудлага эвдрэхгүй) |
| `src/app/api/auth/phone/{register,reset}/route.ts` | жижиг засвар | `intent` дамжуулна |
| `src/lib/constants.ts` | засвар | `FEATURE_FLAGS.sms_otp`, `RATE_LIMITS.otpSend*`/`otpCheck`, `SMS_OTP` (brand `"Vonscent"`, `codeLength: 6`, `ttlSec: 300`, `resendCooldownSec: 60`) |
| `src/lib/env.ts`, `.env.example` | засвар | `WESEND_API_KEY`, `WESEND_WEBHOOK_SECRET` |
| `scripts/reset-test-data.ts`, `scripts/db-clone.ts` | шалгах | хүснэгтийн нэр өөрчлөгдөхгүй тул засвар хэрэггүй байх магадлалтай |
| `docs/spec/development.md` §9.1 | засвар | баталгаажуулалтын хоёр provider |

### 4.2 Migration `0205_sms_otp.sql` (expand only)

```sql
-- WeSend OTP-ийн сесс нь verify.mn-ийнхтэй нэг хүснэгтэд (consumeVerifiedSession нэг байх).
alter table verify_mn_sessions add column if not exists provider text
  check (provider in ('verify_mn', 'wesend'));          -- null = хуучин мөр (verify.mn)
alter table verify_mn_sessions add column if not exists intent text
  check (intent in ('register', 'reset', 'change_passcode', 'phone_change'));
-- WeSend-д callback байхгүй. NOT NULL-ийг сулруулах нь хуучин кодтой нийцтэй.
alter table verify_mn_sessions alter column callback_token drop not null;

insert into feature_flags (key) values ('sms_otp') on conflict do nothing;
```

- Хүснэгтийн нэрийг (`verify_mn_sessions` → `phone_verifications`) **одоо солихгүй**: нэр солих
  нь expand биш. verify.mn-ийг устгах PR-д хамт.
- WeSend-ийн `id`-г `session_id`-д хадгална (unique хэвээр).
- Хаалттай үед энэ migration ямар ч өгөгдөл хуримтлуулахгүй: trigger/cron нэмээгүй, мөрийг
  зөвхөн `/api/auth/otp/send` бичдэг бөгөөд тэр нь туггүй бол 404.
- Дараалал: `pnpm db:migrate-dev` → dev-д турших → `pnpm db:migrate-prod` → main руу merge.

## 5. Урсгал ба API

### 5.1 `POST /api/auth/otp/send`

Body (Zod): `{ phone: /^\d{8}$/, intent: "register" | "reset" | "change_passcode" }`

1. `isFeatureEnabled("sms_otp")` хаалттай → 404.
2. `isWeSendConfigured()` биш → 503 `OTP_UNAVAILABLE` (+fallback).
3. Rate limit (WeSend руу залгахаас **өмнө**): `otpSendIp`, `otpSendPhone`. Одоо SMS бүрийг бид
   төлөх тул verify.mn-ийнхээс хатуу (§7).
4. Intent шалгалт (одоогийн `verify-mn/start`-тай адил, SMS-ийн мөнгө төлөхөөс өмнө):
   `register` + бүртгэлтэй → 409; `reset` + бүртгэлгүй → 404;
   `change_passcode` → нэвтэрсэн байх, `phone` нь **сессийн** утас (client-ийн утгыг үл
   тоомсорлоно); эс бөгөөс 401.
5. Resend cooldown: тухайн утасны сүүлийн `wesend` мөр 60 секундээс бага настай бол 429
   (`retryAfter`). WeSend өөрөө хуучин кодыг хүчингүй болгодог тул шинэ мөр үүсгэнэ.
6. `wesend.createVerify({ to: phone, brand: "Vonscent", code_length: 6, ttl: 300, locale: "mn" })`.
   **Retry хийхгүй** — create дахин дуудвал өмнөх код хүчингүй болдог, idempotency key авдаггүй.
7. Мөр insert: `{ session_id: id, provider: 'wesend', intent, phone, user_id, expires_at }`.
8. Хариу: `{ sessionId, expiresAt, resendAfterSec: 60 }`. Кодыг хэзээ ч буцаахгүй/log-д бичихгүй.

### 5.2 `POST /api/auth/otp/check`

Body: `{ sessionId: string, code: /^\d{6}$/ }`

1. Туг хаалттай → 404. Rate limit `otpCheck` (IP).
2. Мөр `provider='wesend'`, `status='PENDING'` байх ёстой; үгүй бол 400 `NOT_FOUND`.
3. `wesend.checkVerify(id, { code })`:

| WeSend | Манай хариу | UI |
|---|---|---|
| 200 `approved` | мөр → `VERIFIED`, `verified_at=now()`; `{ ok: true }` | passcode алхам руу |
| 422 `invalid_code` | 400 `WRONG_CODE` + `attemptsRemaining` | «Код буруу (N оролдлого үлдсэн)» |
| 429 `max_attempts_reached` | 429 `TOO_MANY_ATTEMPTS`; мөр `EXPIRED` | «Хэт олон буруу оролдлого. Шинэ код авна уу» (24ц-т 10 буруу бол шинэ код ч авч чадахгүй) |
| 410 `verification_expired` | 410 `EXPIRED`; мөр `EXPIRED` | «Хугацаа дууссан. Дахин илгээнэ үү» |
| 400 `invalid_request` (аль хэдийн approved) | `GET /v1/verify/{id}` → approved бол VERIFIED болгоод ok (сүлжээ тасарсны дараах давтан даралт) | — |
| бусад / 5xx | 502 `CHECK_FAILED` | «Алдаа гарлаа, дахин оролдоно уу» |

Тэмдэглэл: `consumeVerifiedSession`-ийн «`expires_at` + 10 мин» шинэлэг байдлын дүрэм
WeSend-д ч адил ажиллана (ttl 300с).

### 5.3 Бүртгэл / сэргээх (`PhoneAuthForm`)

- Алхам 1: нэр (бүртгэлд) + утас → «Код илгээх». Алхам 2: 6 оронтой код (бүрэн оруулмагц
  автоматаар check). Алхам 3: шинэ passcode ×2 → одоогийн `phone/register` | `phone/reset`
  (`sessionId`-тай). `StepIndicator` 1·2·3 хэвээр.
- `SmsHelp` (дэлгүүрийн утас/Messenger)-ийг алхам 2-т үлдээнэ.
- Анхаар: `/register` нь ISR хуудас бол `useFeatureFlag` нь client context-оос — сервер дээр
  `new Date`/random гаргахгүй (CLAUDE.md «ISR тогтмол»). Тоолуурыг зөвхөн client effect-д.

### 5.4 Нууц код солих (`PasscodeDialog` + `change-passcode`)

`sms_otp` асаалттай үед:
1. Dialog нээгдэхэд «Таны **9911 ••33** дугаарт код илгээх» → `otp/send { intent: "change_passcode" }`
   (сервер утсыг сессээс авна).
2. 6 оронтой код → `otp/check`.
3. Шинэ код ×2 → `POST /api/auth/phone/change-passcode { sessionId, next }`.

Сервер: body нь `{ current, next }` **эсвэл** `{ sessionId, next }` (Zod union).
`sessionId` хувилбарт `consumeVerifiedSession(sessionId, { intent: "change_passcode", phone: sessionPhone })`
— утас нь нэвтэрсэн хэрэглэгчийнхтэй таарах ёстой. Дараа нь одоогийн шиг `updateUserById`
+ дахин sign-in + `clearLoginAttempts`. Хаалттай үед `sessionId` хувилбарыг 404/400 болгоно.

Давуу тал: одоогийн кодоо мартсан хүн ч солиж чадна; нээлттэй сесс хулгайлагдсан ч утасгүй
бол солих боломжгүй (одоогийнхоос сул биш). **§10-ийн асуулт 1-ийг шийдсэний дараа эцэслэнэ.**

## 6. Webhook ба мониторинг

`POST /api/wesend/webhook` (Vercel cron биш, гадны push):

- `req.text()`-ээр raw body → `WeSend-Signature: t=…,v1=…`; `v1 = HMAC-SHA256(secret, "${t}.${body}")`,
  `timingSafeEqual`, `t` 5 минутаас хуучин бол 400. Зөвхөн дараа нь JSON parse.
- 10 секундэд 2xx буцаах ёстой → хариугаа эхэлж өгөөд ажлыг `after()`-т.
- Давхардал: `WeSend-Delivery`/`id`-аар — эвентүүд ховор тул тусдаа хүснэгт хийхгүй,
  мэдэгдэл давхардсан ч хор хөнөөлгүй (balance.low нь «нэг уналтад нэг удаа»).
- `balance.low` → `notifyAdmin()` (Telegram) + `admin_notifications`. `balance.empty` → мөн
  адил + Sentry error («OTP зогслоо — fallback verify.mn ажиллаж байна»). `credits.expiring` → Telegram.
- Rate limit `wesendWebhook` (qpayWebhook-тэй адил хоёр дахь давхарга).
- Sentry: WeSend-ийн бүх non-4xx-user алдааг `request_id`-тай capture (код, утсыг бүтнээр биш —
  `mask`-аар).
- WeSend dashboard-д: webhook URL `https://vonscent.mn/api/wesend/webhook`, `balance.low` threshold
  (≈ 3 хоногийн хэрэглээ, §7).

## 7. Зардал ба хамгаалалт (SMS pumping)

- Код бүр 80₮ (1 хэсэг), **баярын өдөр ×2**: 2026-12-31 – 2027-01-01, Цагаан сар 2027-02-06 – 02-09.
  Brand-ийг латинаар (`Vonscent`) — кирилл brand нь бүх мессежийг Unicode болгоно.
  `locale: "mn"`-ийн загвар кирилл эсэх нь docs-д байхгүй → sandbox-ийн хариуны `credits`-ээр
  шалгана (80 биш гарвал `locale: "en"`-г бодно).
- Rate limit (санал, Sentry-ийн 429-ийг харж тааруулна):
  - `otpSendPhone`: 3 / 10 мин (+ 60с cooldown)
  - `otpSendIp`: 10 / 10 мин (анх 5 байсан — NAT ард олон хэрэглэгч тул 2026-12-10-нд 10 болгов)
  - `otpCheck`: 20 / 10 мин (IP) — WeSend өөрөө кодонд 5, дугаарт 24ц-т 10 буруу зөвшөөрнө
  - Өдрийн нийт дээд хязгаар (`otpSendGlobal`, ж: 500/өдөр) — довтолгооны үед зардлыг таслана;
    давбал `OTP_UNAVAILABLE` → verify.mn fallback (хэрэглэгч өөрөө төлдөг) рүү.
- `register` intent нь бүртгэлтэй дугаар руу, `reset` нь бүртгэлгүй дугаар руу SMS илгээхгүй.
- WeSend-ийн нэг дугаарын хязгаар (10 мин 5, 24ц 20) нь давхар хамгаалалт.
- Prod key-ийн хамгаалалт: `VERCEL_ENV === "production"` үед key `ws_test_`-ээр эхэлбэл
  `isWeSendConfigured()` false + Sentry — sandbox key prod-д орвол хэн ч `000000`-аар бүртгүүлнэ.

## 8. Орчин, тохиргоо

| | dev / `dev` preview (`.env.dev`) | prod (`.env.prod`, Vercel Production) |
|---|---|---|
| `WESEND_API_KEY` | sandbox `ws_test_…` — код үргэлж `000000`, кредит хасахгүй, 1000/өдөр | live `ws_…` |
| `WESEND_WEBHOOK_SECRET` | sandbox project-ийн `whsec_…` (сонголттой) | live `whsec_…` |
| `sms_otp` туг | асаалттай (клиент турших) | хаалттай → release өдөр асаана |
| `VERIFY_MN_API_KEY` | хэвээр | **хэвээр (fallback)** |

WeSend аккаунт: хуулийн этгээдээр бүртгүүлэх, **ДАН баталгаажуулалт** (live илгээлтэд заавал),
кредит цэнэглэх (хамгийн бага 10,000 кредит, буцаагдахгүй, 365 хоног). Trial үед зөвхөн
эзэмшигчийн дугаар руу илгээнэ (`trial_recipient`).

## 9. Судалгааны баримтаас зөрсөн / шинээр тодорсон зүйл (docs 2026-12-01)

- **Илгээгч 157010** — API docs-д байхгүй ч нүүр хуудас, `/mass-sms`-д «Зургаан оронтой 157010
  тусгай дугаараас очно», операторуудын зөвшөөрөгдсөн жагсаалтад бүртгэлтэй гэж бичсэн. Өөрийн
  илгээгчийн нэр/дугаар тохируулах боломжгүй — зөвхөн текстийн угтвар `Vonscent:`. ONDO, Lime
  болон бусад оператор руу **72727010** дугаараас очно (WeSend, 2026-12-10). Илгээгч оператороос
  хамаарч өөр тул UI-д «157010-аас код ирнэ» гэж бичихгүй (зөвхөн «SMS-ээр»).
  ⚠️ «Бусад оператор» дотор Lime багтах эсэхийг prod-оос өмнөх бодит дугаарын туршилтаар (§11) шалгана.
- `code_length`, `code_type`-ийн default нь project тохиргооноос (байхгүй бол 6, digits) →
  бид үргэлж ил дамжуулна.
- Sandbox код нь урт тутамд тэг (`000000` / `0000`).
- Brand угтвар `"{brand}:"` (хоёр цэг тооцогдоно), brand ≤ 20 тэмдэгт.
- Verify-ийн хүргэлтийн төлөв (DLR) **байхгүй**: «sent» = оператор хүлээж авсан. Код ирээгүй
  гэх гомдлыг WeSend-ийн талаас шалгах боломжгүй → UI-д «Дахин илгээх» + fallback чухал.
- Verify-ийн хэрэглэгч тутмын хязгаарт (10мин/24ц) тоологдох эсэх тодорхойгүй.
- SDK verify-г retry хийдэггүй (зөв), бусад send/read-ийг 2 удаа retry хийдэг.
- ~~Сарын суурь хураамжийн зөрүү~~ → **сарын суурь хураамж байхгүй** (WeSend, 2026-12-10):
  кредит хангалттай үед зогсолтгүй ажиллана. `subscription_required` нь зөвхөн суурь хураамж
  идэвхтэй байсан үеийн алдаа тул цаашид гарахгүй (кодонд fallback жагсаалтад хамгаалалт болгон үлдээв).
- Sandbox түлхүүр ДАН-аас өмнө ч, trial дууссаны дараа ч ажиллана; project тутамд **24 цагт 1,000**
  sandbox мессеж. Live руу: ДАН баталгаажуулалт + кредит урьдчилан цэнэглэх + sandbox key-г live-аар солих.
- Status page: <https://status.shop.mn>. Дэмжлэг: support@wesend.mn, 7070-7010.
- Terms 4.3: хүсэлтээр 3 ажлын өдөрт бизнесийн нотолгоо (гэрчилгээ, сайт, мессежийн загвар)
  өгөхгүй бол илгээлт зогсоно → бэлэн байлгах.

## 10. Нээлттэй асуулт (хэрэгжүүлэхээс өмнө шийдэх)

1. ~~Нууц код солих: орлох уу, нэмэлт үү?~~ → **Орлох** гэж хэрэгжүүлэв: туг асаалттай үед SMS
   код + шинэ код; SMS илгээх боломжгүй бол (fallback) одоогийн кодоор. Өөрчлөх бол
   `passcode-dialog.tsx`-д л.
2. ~~WeSend-ээс: ONDO/Lime-ийн «өөр маршрут»-ын илгээгч, сарын суурь хураамж / trial-ийн зөрүү~~ →
   хариу ирсэн (§9): суурь хураамжгүй, ONDO/бусад → 72727010, status.shop.mn.
3. Өдрийн нийт хязгаар (`otpSendGlobal`, одоо **500/өдөр** = ≤ 40,000₮) ба `balance.low` threshold —
   сарын бүртгэлийн тооноос хамаарна (одоогийн `verify_mn_sessions`-ийн сарын VERIFIED тоогоор тооцно).

**WeSend-ээс асуусан (2026-12-01) → хариу ирсэн (2026-12-10), §9-д тусгав.** Кодонд өөрчлөлт
шаардаагүй. Зардал = зөвхөн кредит (сарын тогтмол зардалгүй).

## 11. Тест

- **Unit (vitest):** `wesend.ts` — хүсэлтийн хэлбэр, Bearer, алдааны mapping, retry **хийхгүй**;
  `sms-otp.ts` — intent шалгалт, cooldown, approved → VERIFIED, `invalid_request` → GET-ээр
  сэргээх; webhook-ийн гарын үсэг (зөв/буруу/хуучин `t`); `consumeVerifiedSession` intent/утас
  таарахгүй үед NOT_VERIFIED; change-passcode-ийн хоёр body хувилбар.
- **E2E (Playwright):** одоо auth e2e байхгүй, демо горимд сан байхгүй тул бүртгэлийн бүтэн урсгал
  ажиллахгүй. `DEMO_FEATURE_FLAGS=sms_otp`-тэй үед `/register`-д код оруулах UI гарч,
  хаалттай үед хуучин дэлгэц гарахыг шалгах UI тест (`/api/auth/otp/send`-ийг `page.route`-аар mock).
- **Гараар (dev preview, sandbox):** бүртгэл / сэргээх / солих → `000000`; буруу код ×5;
  хугацаа дуусах; «Дахин илгээх» (хуучин код хүчингүй); `99000001` → fallback товч гарч
  verify.mn урсгал ажиллах; туг унтраахад хуучин урсгал.
- **Prod-оос өмнө:** live key-ийг локал орчинд (`.env.local`, dev сан) түр тавьж
  Mobicom, Unitel, Skytel, G-Mobile, ONDO-ийн бодит дугаар руу код ирэх хугацаа, SMS-ийн текст,
  хэсгийн тоо (`credits`). Мөн туршиж тогтоох (WeSend-ээс асуухгүй):
  - `locale: "mn"`-ийн текст кирилл/латин, нэг SMS 80 кредит эсэх (хариуны `credits`);
  - verify нь дугаарын хязгаарт (10 мин 5 / 24ц 20) тоологдох эсэх — нэг дугаар руу 6 удаа илгээж
    `recipient_rate_limited` гарах эсэх;
  - нэхэмжлэх/НӨАТ-ын баримт — dashboard-оос кредит авахдаа шалгана.
- PR-аас өмнө: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`, UI-д нөлөөлөх тул `pnpm test:e2e`.

## 12. Нэвтрүүлэх дараалал

1. WeSend: аккаунт, ДАН, sandbox + live project, API key, webhook secret; кредит цэнэглэх.
2. `feat/sms-otp-wesend` (dev-ээс) — migration + код + тест, нэг PR → dev.
3. `pnpm db:migrate-dev`; dev Vercel env-д sandbox key; dev-д `sms_otp` асаах → клиент турших.
4. Prod Vercel env-д live key + webhook secret; `pnpm db:migrate-prod` (туг хаалттай орно).
5. dev → main release (туг хаалттай — prod-д өөрчлөлт харагдахгүй, юу ч хуримтлагдахгүй).
6. Release өдөр: prod-д `sms_otp` асаах → эхний 24–48 цаг Sentry, WeSend dashboard, кредит,
   `verify_mn_sessions` (provider='wesend' VERIFIED/нийт харьцаа)-г хянах.
7. Асуудал гарвал → туг унтраах (§2.1). Тогтворжсоны дараа: 2-р үе (профайлын утас, мэдэгдлийн
   SMS); дараа нь verify.mn-ийг устгах эсэхийг шийдэх — туг ба verify.mn кодыг устгах,
   хүснэгтийн нэр солих нь тусдаа PR.

### PR тайлбарт (CLAUDE.md)
- Туг: `sms_otp`. Migration: `0205_sms_otp.sql`.
- Хаалттай үед хуримтлагдахгүйг шалгасан: `otp/send`, `otp/check` → 404 (тест), webhook нь
  зөвхөн мэдэгдэл илгээдэг (өгөгдөл бичихгүй), migration-д trigger/cron байхгүй.

## 13. Ажлын хэмжээ (тооцоо)

| Ажил | Хугацаа |
|---|---|
| Migration, `wesend.ts`, `sms-otp.ts`, route ×3 + unit тест | ~0.5 өдөр |
| `PhoneAuthForm`, `OtpCodeStep`, `useSmsOtp`, fallback | ~0.5 өдөр |
| `PasscodeDialog` + `change-passcode` | ~0.25 өдөр |
| E2E, гараар турших, docs | ~0.25 өдөр |
| **Нийт** | **≈ 1.5 өдөр** (WeSend аккаунт/ДАН-ыг оруулахгүй) |
