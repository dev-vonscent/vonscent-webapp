# Development — vonscent.mn

Үнэртэн (perfume decant) худалдааны вэбсайт. Бүтэн савнаас 5/10/20ml багцаар салгаж зарна.
Энэ баримт нь техникийн стек, архитектур, кодын дүрмийг тодорхойлно.

---

## 1. Tech Stack

| Давхарга | Сонголт | Тайлбар |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript** | SSR/SSG, route handlers (API) |
| UI | **shadcn/ui + Tailwind CSS** | Component library, design tokens |
| Database | **Supabase (Postgres)** | Доорх §2-т сонгосон шалтгаан |
| DB хандалт | **Supabase client (supabase-js)** | Query, type generation (`supabase gen types`) |
| Migration | **Supabase migrations (SQL) + Supabase CLI** | Schema хувилбарлах |
| Auth | **Supabase Auth** + имэйл/нууц үг + Google/Facebook | Имэйл OTP, social Supabase-аас. Утасны OTP тусдаа (доор) |
| Утасны OTP | **Mobicom SMS service** (өөрийн OTP урсгал) | Supabase phone auth биш — route handler + Mobicom API |
| Storage | **Supabase Storage** | Барааны зураг, blog зураг (public bucket `product-images`) |
| Validation | **Zod + react-hook-form** | Form + API input validation |
| Data fetching | **TanStack Query** | Server state, `useMutation`, cache |
| State (client) | **Zustand** | Сагс (cart), UI state |
| Dark mode | **next-themes** | CSS variable theming |
| Package mgr | **pnpm** | Хурдан, диск хэмнэлттэй |
| Payment | **QPay** | Монголын төлбөрийн систем |
| Email | **Resend** (free tier) | Newsletter, захиалгын баримт (transactional). Auth имэйл нь Supabase-ээс (custom SMTP = Resend болгож болно) |
| Cron / scheduled | **Supabase pg_cron** | Авто "Дууссан" төлөв, доод хязгаар, тайлан |
| Analytics | **Google Analytics 4 + Meta Pixel** | Техникийн шаардлагаас |
| Deploy | **Vercel** (free/hobby) | Next.js native hosting |

> Бүх сонголт free plan дээр ажиллана. Production scale болоход Supabase, Vercel paid руу хялбар шилждэг (Storage нь Supabase дотор).

---

## 2. Database / Backend сонголт

**Шийдвэр: Supabase (Postgres) + Auth + Storage багц, `supabase-js` client-ээр query.**

Supabase нь зөвхөн DB биш — **Postgres + Auth + Storage + Realtime**-ийг нэг дороос өгдөг.
Энэ нь Auth.js-ийг өөрөө угсрах ажлыг хэмнэж, OTP / social login-ийг бэлнээр өгнө.

| Хэрэглээ | Хэрэгсэл |
|---|---|
| Relational DB | Supabase Postgres (transaction, foreign key, index) |
| DB хандалт | Supabase client (`supabase-js`) — query, insert, update |
| Schema / migration | Supabase migrations (SQL) + Supabase CLI |
| Type-safety | `supabase gen types typescript` → DB-ээс TS төрөл үүсгэнэ |
| Нэвтрэлт | Supabase Auth (имэйл + нууц үг, имэйл OTP, Google/Facebook) |
| Утасны OTP | Mobicom SMS — өөрийн OTP урсгал (route handler, доорх §9.1) |
| Барааны зураг | Supabase Storage (public bucket) |

**Plan:** Free-ээр эхэлж, бодит трафик гарахад **Pro (~$25/сар)** руу шилжинэ.
Pro нь 8 GB DB, 100 GB storage, 100K MAU, өдрийн backup, pause-гүй ажиллагаатай —
үнэртний дэлгүүрийн дата хөнгөн тул олон хэрэглэгчтэй болсон ч удаан хүрэлцэнэ
(зардал голчлон **compute** add-on-оос хамаарна, storage-аас биш).

**DB хандалт:** ORM (Drizzle г.м.) ашиглахгүй — Supabase-ийн **`supabase-js` client**-ээр
шууд query хийнэ. Schema-г **Supabase migrations (SQL)**-аар хувилбарлаж, `supabase gen types`-ээр
TypeScript төрөл үүсгэн type-safety хангана.

> Анхаар: эх `requirement.md`-д "Supabase ашиглахгүй" гэж байсныг **Supabase ашиглахаар өөрчилсөн**.

---

## 3. Архитектур ба Folder бүтэц (Next.js App Router)

```
src/
  app/                      # routes (App Router)
    (shop)/                 # Public — нүүр, каталог, бараа, сагс, checkout
    (account)/              # Нэвтэрсэн — профайл, захиалга, wishlist
    (admin)/                # Админ панел (role-gated)
    api/                    # Route handlers (QPay webhook, OTP, серверийн API)
  components/
    ui/                     # shadcn компонентууд (генерат — шууд засахгүй)
    shared/                 # дахин ашиглагдах wrapper компонент
  features/                 # домэйнаар бүлэглэнэ
    products/  catalog/  cart/  checkout/  orders/  auth/  admin/ ...
      components/           # тухайн домэйны компонент
      hooks/                # тухайн домэйны hook (TanStack Query г.м.)
      api.ts                # тухайн домэйны өгөгдлийн дуудлага (supabase / route handler)
  lib/
    api-client.ts           # fetch wrapper (base URL, auth header, алдаа боловсруулалт)
    supabase/               # Supabase client (server / browser)
    pricing/                # ml шатлалын тооцооны цөм (доорх §5)
    storage/                # Supabase Storage helper
    validators/             # Zod schemas
    constants.ts            # magic утга / тогтмолыг төвлөрүүлнэ
  db/
    types.ts                # `supabase gen types` гаралт (DB → TS төрөл)
supabase/                   # ⚠ project root-д (Supabase CLI конвенц)
  migrations/               # SQL migrations
  config.toml               # local dev тохиргоо
```

**Дата урсгалын дүрэм:**
- **UI-д бизнес логик бичихгүй** — өгөгдөл `features/*/api.ts` болон service давхаргаас ирнэ.
- **Server** (Server Component, route handler) → `supabase` client рүү шууд ханддаг.
  `SUPABASE_SERVICE_ROLE_KEY` зөвхөн энд, client-д хэзээ ч гарахгүй.
- **Client** → TanStack Query → `lib/api-client.ts` → `app/api` route handler → supabase.
- DB query client-ээс шууд эмзэг өгөгдөл рүү хандахгүй (route handler-аар дамжина).

**Өгөгдлийн дүрэм:**
- Бүх гадны input-ыг Zod-оор баталгаажуулна (форм, API request/response).
- Мөнгөн дүнг **integer (₮-ийн бүхэл нэгж)**-ээр хадгална — float ашиглахгүй.
- ml үлдэгдэл, ml хэмжээг тодорхой нэгжтэйгээр (integer/decimal) хадгална.

---

## 4. Эрхийн түвшин (Roles)

| Role | Эрх |
|---|---|
| `guest` | Үзэх, сагсанд нэмэх (local), зочноор захиалах |
| `customer` | Захиалга, профайл, wishlist, loyalty оноо |
| `courier` | Захиалгын төлөв шинэчлэх (хүргэлт) |
| `operator` | Бараа, захиалга, контент удирдах |
| `super_admin` | Бүх эрх + тохиргоо, эрх олгох |

Route-level middleware-ээр `(admin)` бүлгийг хамгаална. Route handler бүр дотор эрх дахин шалгана (defense in depth).

---

## 5. ml багцын үнэ (гар үнэ)

Үнийг **админ өөрөө бичнэ**. Хэмжээ бүрд (5/10/20ml) `product_variants.price`
талбарт ₮ дүн шууд хадгалагдана — коэффициент, автомат тооцоо, override гэж
байхгүй (`0027_manual_pricing.sql`).

- Хэмжээ **зөвхөн 5/10/20ml** — `ML_SIZES` (`src/lib/constants.ts`) болон DB-ийн
  `product_variants_ml_check` хоёулаа хаалттай жагсаалт болгож барина.
- Захиалгын RPC-үүд `variant_price(v)` дамжуулж төлбөр тооцох тул нэгж үнэ нэг
  л эх сурвалжтай.
- `products.bottle_price` / `bottle_ml` нь **үнэд нөлөөлөхгүй**. Эдгээр нь
  үлдэгдэл (эх савны ml) болон борлуулалт/ашгийн тайланд ашиглагдана — §6, §7.6.

---

## 6. Inventory логик (эх савны ml)

Үлдэгдлийг гурван хэмжигдэхүүнээр хөтөлнө: **on_hand** (бодит байгаа ml),
**reserved** (захиалгаар түр нөөцөлсөн ml), **available = on_hand − reserved**.

- Бараа бүр **эх савны ml үлдэгдэлтэй** (ж: 100ml → on_hand).
- **Reserve (нөөцлөх):** захиалга **өгөх үед** сонгосон ml-ийг `reserved`-д нэмнэ.
  Зөвхөн `available ≥ хэрэгцээт ml` бол захиалга үүснэ (oversell-аас сэргийлнэ).
- **Commit:** захиалга **биелэх/хүргэгдэх** үед `reserved` ба `on_hand` хоёроос ml хасна.
- **Release (суллах):** захиалга цуцлагдах / төлбөр амжилтгүй болоход `reserved`-ийг буцаана.
- **Хугацаа:** төлбөр хүлээж байгаа захиалгын reserve-д timeout тавьж (ж: 30 мин),
  хугацаа дуусвал автоматаар release (pg_cron-оор) — нөөц гацахаас сэргийлнэ.
- Restock бүртгэл нь `on_hand`-ийг нэмнэ (audit log-той).
- `available` доод хязгаараас доош орвол админд сэрэмжлүүлэг; `available = 0` бол "Дууссан" төлөв автоматаар.
- Бүх хасалт/нөөцлөлт нь **transaction + row lock** дотор (`SELECT ... FOR UPDATE`),
  нарийн логикийг Postgres **RPC (function)** болгож хийнэ (race condition-оос сэргийлнэ).

### 6.1 Савны түгжээ — хоосон сав (0095)

Дээрх бүхэн нь эх савны **шингэн** ml-ийн тухай. Түүнээс **тусдаа** нөөц бол
декант цутгах **хоосон сав**: ml бүрт гурван өнгөтэй ирдэг ба өнгө нь барааны
хүйсээр (`products.gender`) хуваарилагдана.

- `bottle_stock (gender, ml, is_active, note)` — 12 мөр. Админ
  `/admin/bottles`-оос унтраална; тэр хослолтой БҮХ бараа тэр хэмжээгээрээ
  зарагдахаа болино.
- `product_variants.is_active` (бараа тус бүрийн гарын унтраалга) **хөндөгдөхгүй**:
  сав ирээд түгжээг нээхэд өмнө нь зориуд хаасан хэмжээ нээгдэх ёсгүй.
- Ховор тохиолдолд (өөр өнгийн саванд цутгах) нэг бараа/хэмжээг
  `product_variants.bottle_override`-оор чөлөөлнө. Түгжээг нээхэд админаас
  эдгээрийг цуцлахыг асууна — үлдвэл ДАРААГИЙН түгжээнд чимээгүй нэвчинэ.
- Зарагдах эсэхийн дүрэм нэг газарт: SQL талд `variant_sellable()`, TS талд
  `features/products/sellable.ts`. `catalog_items`, `global_search()`,
  `product_variants_for()`, `mapProduct()` дөрвүүлээ эднээс уншина.
- `place_order()` нь reserve хийхээсээ өмнө савыг шалгаж `BOTTLE_UNAVAILABLE`
  гэж унана — сагс localStorage-д долоо хоногоор суудгийн эсрэг сүүлийн
  хамгаалалт.

---

## 7. Code Rules

**7.1 Ерөнхий зарчим**
- **TypeScript strict mode** заавал. `any` хэрэглэхгүй (зайлшгүй бол `unknown` + zod).
- **API-first** — UI-д бизнес логик битгий бич. Өгөгдөл API/service давхаргаас ирнэ.
- **zod нэг эх сурвалж** — форм, API request/response бүгд zod-оор validate.
- Файл/фолдер нэрлэлт: `kebab-case`, React компонент: `PascalCase`, function/variable: `camelCase`.
- Нэг компонент = нэг үүрэг. 200+ мөр болвол хуваа.
- ESLint + Prettier — commit бүр цэвэр байх.

**7.2 Styling (Tailwind + shadcn)**
- **Tailwind utility ашигла.** Custom CSS зөвхөн зайлшгүй үед.
- Өнгө/зай/радиусыг **Tailwind theme token**-оор (hardcode хийхгүй). Брэнд өнгийг `tailwind.config`-д тодорхойл (primary navy `#0E1B3B`, дэлгэрэнгүй `design.md`).
- **Gradient ашиглахгүй** — зөвхөн цул өнгө (design.md).
- shadcn компонентыг шууд засахгүй — `components/ui`-д үлдээж, дээр нь wrapper хий.
- **Responsive заавал** mobile-first (`sm: md: lg:`). Бүх дэлгэцэд шалга.
- **Dark mode-д бэлэн** (CSS variable + `next-themes`).

**7.3 Data fetching**
- **Read (жагсаалт, дэлгэрэнгүй):** Server Component (supabase шууд) эсвэл TanStack Query.
- **Mutation (хүсэлт, бүртгэл):** TanStack Query `useMutation` → `lib/api-client.ts`.
- **Бүх client API дуудлага `lib/api-client.ts`-ээр** (fetch wrapper: base URL, auth header, алдаа боловсруулалт).
- `app/api` route handler нь supabase рүү ханддаг — эмзэг үйлдэл бүгд server талд.
- Image бүр `next/image`-ээр, lazy load (Supabase Storage host-ыг `next.config` `remotePatterns`-д бүртгэ).

**7.4 Database (Supabase)**
- Schema өөрчлөлт бүр **Supabase migration (SQL)**-аар, Supabase CLI-аар. Production DB-г dashboard-оор гар аргаар өөрчлөхгүй.
- Schema өөрчлөгдсөн бүрт `supabase gen types`-ээр TS төрлийг дахин үүсгэ.
- Олон бичилттэй үйлдэл (захиалга, inventory) **transaction** дотор — нарийн логикийг Postgres **RPC (function)** болгож `supabase.rpc()`-ээр дууд.
- Index-ийг хайлт/шүүлтийн талбарт (brand, gender, tags, price).
- Client-ээс хандах table-д **RLS policy** тавь.
- **Шинэ table бүрт `enable row level security`** — RLS-гүй table нь anon key-ээр уншигдаж, бичигдэнэ (0131-ын `restock_log`).
- **`products` нь баганын түвшний SELECT-тэй** (0131): өртөг (`bottle_price`), `reference_image_url` anon/authenticated-д хаалттай. Шинэ багана нэмбэл автоматаар нийтэд **харагдахгүй** — дэлгүүрт хэрэгтэй бол migration-д `grant select (col) on products to anon, authenticated`. Нууц багана бол админ `admin_product_private()`-ээр уншина.

**7.5 Аюулгүй байдал**
- Бүх input zod-оор. Server талд дахин шалга (client validation найдварлахгүй).
- Эрх шалгалт route handler бүр дотор. Зөвхөн middleware-д найдахгүй.
- Нууц (service role key, QPay credential) зөвхөн env-д, client bundle-д орохгүй (`NEXT_PUBLIC_` биш).
- QPay webhook гарын үсэг/баталгаажуулалтыг шалга.
- **Нээлттэй бичилтийн цэг бүрт хүсэлтийн хязгаар** — `enforceRateLimit()`
  (§9.7). Zod шалгалтын дараа, үнэтэй ажил (RPC, sharp, имэйл) эхлэхээс өмнө.

**7.6 Git**
- Branch: `main` (production), `dev` (integration), feature: `feat/<name>`, fix: `fix/<name>`.
- `main`-д шууд push хийхгүй — PR-аар.
- Commit: **Conventional Commits** (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`). Жижиг, утга бүхий commit.
- Migration ба түүнийг ашиглах код нэг PR-д.

**7.7 Чанар**
- PR-аас өмнө `pnpm lint` + `pnpm typecheck` цэвэр байх.
- Нэрлэлт ойлгомжтой англиар (UI текст Монголоор).
- Magic number/string-ийг `lib/constants.ts`-д.
- `// TODO:`-д шалтгаан бич.
- Pricing цөм (`lib/pricing`) ба inventory логикт **unit test заавал**.
- Critical flow (checkout, төлбөр) дээр гар аргаар тест хийж баталгаажуул.

**7.8 Хүртээмж ба гүйцэтгэл**
- Семантик HTML, `alt`, фокус харагдац, keyboard navigation.
- Зураг lazy load, шаардлагатай хэсгийг л client bundle-д.

**7.9 Орчны хувьсагч**
- Нууцыг кодод битгий бич. `.env.local` ашигла, `.env.example`-д түлхүүр нэрсийг тэмдэглэ (шинэ env нэмэгдэх бүрт шинэчил).
- Client-д ил гарах хувьсагч зөвхөн `NEXT_PUBLIC_` угтвартай (дэлгэрэнгүй §8).

---

## 8. Орчны хувьсагч (env)

```
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=   # зөвхөн server, нууц
DATABASE_URL=                # Supabase Postgres connection (зөвхөн CLI migration-д)
# Social login-ийг Supabase dashboard дотор Google/Facebook provider-ээр тохируулна

# Storage (Supabase Storage — public bucket)
NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET=product-images

# Payment / Email / SMS
QPAY_USERNAME= / QPAY_PASSWORD= / QPAY_INVOICE_CODE=
RESEND_API_KEY=
VERIFY_MN_API_KEY=           # verify.mn MO-SMS баталгаажуулалт (144773 руу SMS) — fallback
WESEND_API_KEY=              # WeSend Verify (SMS OTP, туг `sms_otp`); dev = ws_test_…
WESEND_WEBHOOK_SECRET=       # WeSend webhook (balance.low/empty) — whsec_…
AUTH_PASSCODE_PEPPER=        # утас+passcode нэвтрэлтийн нууц pepper (openssl rand -hex 32)
RATE_LIMIT_SALT=             # заавал биш — хүсэлтийн хязгаарын субьект hash-ийн давс
                             # (тавихгүй бол AUTH_PASSCODE_PEPPER-ыг ашиглана)

# Analytics
NEXT_PUBLIC_GA_ID=           # GA4
NEXT_PUBLIC_META_PIXEL_ID=
```

---

## 9. Шийдвэрүүд ба анхаарах зүйл

### 9.1 Нэвтрэлт (шийдсэн)
Хоёр давхаргаар:
- **Supabase Auth** — имэйл + нууц үг, **имэйл OTP**, **Google / Facebook** social login.
- **Утасны баталгаажуулалт — verify.mn MO-SMS** (Supabase phone auth Монголын
  gateway дэмждэггүй; Mobicom OTP-ийн эхний mock-ийг 0029-д устгасан):
  1. Сервер verify.mn дээр сесс үүсгэж санамсаргүй 6 оронтой код гаргана
     (`POST /api/auth/verify-mn/start`).
  2. Хэрэглэгч кодоо **өөрийн утаснаас 144773 дугаарт** илгээнэ (СМС-ийн
     төлбөр 150₮-ийг хэрэглэгч төлнө; бидэнд СМС илгээх зардал гарахгүй).
  3. Клиент 3 сек тутам `status`-ыг шалгана; verify.mn callback-аар дохио өгнө.
     Callback гарын үсэггүй тул түүнд шууд итгэлгүй төлөвийг үргэлж дахин
     шалгаж байж `profiles.phone_verified`-ыг тэмдэглэнэ.
- **SMS OTP — WeSend Verify** (туг `sms_otp`, 0205, 2026-12;
  docs/planning/sms-otp-wesend-plan.md): бүртгэл, нууц код сэргээх/солихдоо бид
  6 оронтой код илгээнэ (`/api/auth/otp/send` → `/check`). Баталгаажсан сесс нь
  verify.mn-ийнхтэй нэг `verify_mn_sessions` хүснэгтэд (`provider='wesend'`) тул
  register/reset/change-passcode нь `consumeVerifiedSession()`-ээр ялгаагүй claim
  хийнэ. SMS бүрийг бид төлнө (80₮, баярын өдөр ×2). WeSend-ийн талын алдаа
  (кредит, оператор, дэмжигдээгүй дугаар) эсвэл өдрийн дээд хязгаар → клиент
  verify.mn MO руу автоматаар шилжинэ; тугийг унтраахад бүхэлдээ verify.mn.
  Профайлын утас солих (`PhoneVerify`) одоогоор verify.mn хэвээр.

### 9.2 Inventory нөөцлөлт (шийдсэн)
§6-д **reserve / commit / release** загвараар хэрэгжүүлнэ (oversell-аас сэргийлнэ).
Төлбөр хүлээх reserve-д timeout тавьж, хугацаа дуусвал pg_cron-оор автоматаар release.

### 9.3 Cron (шийдсэн)
**Supabase pg_cron** ашиглана — reserve timeout release, "Дууссан" авто төлөв,
доод хязгаарын сэрэмжлүүлэг, тайлангийн агрегаци. (Vercel hobby cron-ийн хязгаараас зайлсхийнэ.)

### 9.4 Төлбөрийн арга (шийдсэн)
QPay **ба банк шилжүүлэг** хоёул — checkout дээр сонгоно.

### 9.5 Дараа анхаарах (одоо биш)
- **Resend free tier** (≈100 имэйл/өдөр, 3000/сар) — newsletter жагсаалт томрох үед
  paid руу шилжих эсвэл өөр ESP сонгоно.

### 9.6 Функцийн region (шийдсэн)
Supabase project нь **ap-northeast-2 (Seoul)** дээр байдаг тул Vercel функцийг ч
`icn1` (Seoul) дээр гүйлгэнэ — `vercel.json` → `regions: ["icn1"]`. Өгөгдмөл нь
`iad1` (Вашингтон) бөгөөд тэр тохиргоотойгоор `dev.vonscent.mn` дээр хэмжихэд
каталогийн TTFB 520–740ms, нийт 1.3–1.7s байсан: query бүр Ази ↔ АНУ (~220ms
RTT) дамжиж, RSC payload нь бас тэр урт хоолойгоор явж байв.

- `vercel.json`-ы `regions` нь Project Settings → Functions → Region-ыг дардаг.
  Hobby план ч **нэг** region сонгож болно (Pro/Enterprise л олон region авна).
- Static файл, PoP/CDN-д хамаагүй — зөвхөн функц хаана гүйхийг л шийднэ.
- Хүчин төгөлдөр болохын тулд дахин deploy шаардлагатай; дараа нь
  `curl -sI https://dev.vonscent.mn/catalog | grep x-vercel-id` дээр
  `...::icn1::...` гэж харагдана.

### 9.7 API-д хүсэлтийн хязгаар (шийдсэн, 2026-09-13)
Тоолуур нь **Supabase Postgres** дотор, **GCRA** аргаар
(`0076_rate_limits.sql` · `src/lib/rate-limit.ts` · бодлого нь
`RATE_LIMITS`, `src/lib/constants.ts`).

- **Санах ойд тоолохгүй.** Vercel олон instance дулаацуулдаг тул
  process-ын дотоод Map нь «минутад 10»-ыг instance тутамд 10 болгоно.
- **Upstash Redis биш.** Үнэгүй түвшний команд квот дуусахад limiter өөрөө
  унана — яг халдлагын үед. Хамгаалж буй цэгүүд бүгд бага давтамжийн
  бичилт тул Redis-ийн хурд шаардлагагүй, харин handler-ууд ямар ч байсан
  Supabase руу нэг очдог (функц ба DB хоёул `icn1`/Seoul, §9.6).
- **GCRA (түлхүүр тутамд нэг timestamp)**, тогтмол цонхны тоолуур биш:
  цонхны зааг дээрх 2× burst гардаггүй, мөр хуримтлахгүй. Атомик байдал нь
  `insert ... on conflict do update ... where` дээр тогтоно — Postgres мөрийг
  түгжсэний дараа where-ээ шалгадаг тул зэрэг хүсэлтүүд цуврана.
- **Түлхүүр:** нэвтэрсэн бол хэрэглэгчийн id (оператор NAT ард олон
  захиалагчийг нэг IP-ээр гаргадаг), эс бөгөөс IP. Хоёул давсалсан sha256 —
  түүхий IP DB-д ордоггүй.
- **Алдаа гарвал нэвтрүүлнэ (fail-open)** + Sentry. Тоолуурын доголдол
  бодит захиалгыг зогсоох шалтгаан биш.
- Хэрэглэгчид 429 + `Retry-After` ба бэлэн монгол мессеж очно; клиент талд
  `rateLimitMessage()` (`src/lib/rate-limit-client.ts`).
- Хуучирсан мөрийг pg_cron цагт нэг удаа устгана (`prune_rate_limits`).
