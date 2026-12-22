import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

/**
 * Allow remote images from Supabase Storage (when configured) plus the host
 * used by seed data so the demo renders without live storage.
 *
 * `picsum.photos` устгагдав (backlog I1): блогийн зураггүй нийтлэлд
 * санамсаргүй stock зураг тавихаа больсон тул түүнийг зөвшөөрөх шаардлага
 * байхгүй. `images.unsplash.com` нь хэрэгтэй хэвээр — барааны seed зураг
 * (features/products/seed.ts `productImageUrls()`) түүнээс уншина.
 */
const remotePatterns: NonNullable<
  NonNullable<NextConfig["images"]>["remotePatterns"]
> = [
  { protocol: "https", hostname: "images.unsplash.com" },
  // QPay bank/wallet logos, served with the deeplinks on a created invoice
  // (qpay/FINDINGS.md §2). The payment page renders them `unoptimized`, but
  // next/image still refuses a host that is not listed here.
  { protocol: "https", hostname: "qpay.mn" },
  { protocol: "https", hostname: "s3.qpay.mn" },
  // Supabase-ийн хост нь ЗӨВХӨН env-ээс ирнэ (доор). Өмнө нь production-ий
  // project ref энд hardcode хийгдсэн байсныг хасав: production ба preview
  // өөр өөр Supabase project руу заадаг болсон тул тогтмол бичсэн нэг хост нь
  // (а) preview-д production-ий зургийг ачаалах цонх нээж, (б) орчны
  // тусгаарлалтыг кодын түвшинд эвддэг байв. Vercel дээр build бүрд
  // NEXT_PUBLIC_SUPABASE_URL байдаг тул fallback шаардлагагүй.
];

/** `pnpm dev:local` — Storage нь 127.0.0.1 дээр (Next 16 local IP-г хаадаг). */
let localSupabase = false;

if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
    // Supabase public objects: <project>.supabase.co/storage/v1/object/public/...
    remotePatterns.push({
      // Локал Supabase (`pnpm dev:local`) нь http://127.0.0.1:54321.
      protocol: url.protocol === "http:" ? "http" : "https",
      hostname: url.hostname,
      ...(url.port ? { port: url.port } : {}),
      pathname: "/storage/v1/object/public/**",
    });
    localSupabase = ["127.0.0.1", "localhost"].includes(url.hostname);
  } catch {
    // ignore malformed NEXT_PUBLIC_SUPABASE_URL
  }
}

const nextConfig: NextConfig = {
  /**
   * `sharp` is a native module (process-image.ts, ai/generate-image.ts). Next
   * must leave it out of the server bundle and load it from node_modules at
   * runtime — otherwise the whole upload route crashes on import.
   */
  serverExternalPackages: ["sharp"],
  allowedDevOrigins: ["192.168.*.*"],
  devIndicators: false,
  /**
   * Hero-гийн poster (`public/hero`) ба 3D загвар/HDR (`public/models`) —
   * буцаж ирсэн хэрэглэгч дахин татахгүй. Кодын URL бүр агуулгын hash-тай
   * (`heroAsset()` → `?v=`), тиймээс immutable аюулгүй. Файл солибол
   * `pnpm hero:assets` (тест барина).
   */
  async headers() {
    const immutable = [
      {
        key: "Cache-Control",
        value: "public, max-age=31536000, immutable",
      },
    ];
    return [
      { source: "/hero/:path*", headers: immutable },
      { source: "/models/:path*", headers: immutable },
    ];
  },
  /**
   * Нэмэлт барааны хуучин хаяг (2026-12 UX шинэчлэл): «Бүтэн шил» нь
   * `/bottles`, бусад нь `/extras`-ийн таб. Хуудсууд ISR тул `searchParams`
   * уншиж redirect хийхгүй — энд. Түр (307): бүтэц дахин хөдөлж магадгүй.
   * Query нь destination руу дамждаг (Next-ийн өгөгдмөл).
   */
  async redirects() {
    return [
      { source: "/accessories", destination: "/extras", permanent: false },
      {
        source: "/bottles",
        has: [{ type: "query", key: "type", value: "(?<kind>empty|leftover)" }],
        destination: "/extras?type=:kind",
        permanent: false,
      },
      // `/extras?cat=…` → каталогийн хуучин табын redirect (`legacyExtrasHref`).
      {
        source: "/extras",
        has: [{ type: "query", key: "cat" }],
        destination: "/catalog?tab=extras",
        permanent: false,
      },
    ];
  },
  /**
   * Vercel ships only the files its tracer can follow, and the tracer misses
   * libvips' `.so` behind pnpm's symlinks — the linux binary reached the
   * lambda without its shared library and every upload answered a bodyless
   * 500 (`libvips-cpp.so: cannot open shared object file`). Both globs are
   * listed because pnpm keeps the real files under `.pnpm/` and only links
   * them into `@img/`; only the routes that actually touch sharp are listed,
   * since libvips is tens of megabytes per function.
   */
  outputFileTracingIncludes: {
    // AI hero-гийн reference (одоогийн hero-гийн мастер, prompts/hero.md §2) —
    // lambda-д файлаар орж, storage-д нэг удаа хуулагдана (preview-ийн
    // Vercel хамгаалалт өөрийн public файлыг HTTP-ээр татахыг хаадаг).
    "/api/admin/heroes/generations": [
      "./public/desktop.webp",
      "./public/mobile.png",
    ],
    // Бэлгийн картын мэндчилгээний фонт (satori, og-font.ts). `[token]` нь
    // picomatch-д тэмдэгтийн анги болох тул `*`.
    "/api/gift-cards/*/image": [
      "./src/features/gift-cards/fonts/Caveat-Regular.ttf",
    ],
    ...Object.fromEntries(
      [
        "/api/upload",
        "/api/admin/upload",
        "/api/admin/products",
        "/api/admin/products/[id]/images",
        "/api/admin/products/[id]/generate-image",
        "/api/admin/products/[id]/regenerate-image",
        // Нотын зураг (0208): админы оруулсныг sharp-аар 320px webp болгоно.
        "/api/admin/notes/image",
        // Нүүрний hero (0182–0183): upload, AI мастерыг webp болгох.
        "/api/admin/heroes",
        // OG cards re-encode WebP photos to JPEG (lib/og.tsx). Keys are matched
        // with picomatch `contains`, where `[slug]` would be a character class —
        // the bare segment name matches all three routes reliably.
        "opengraph-image",
      ].map((route) => [
        route,
        [
          // Vercel's runtime is glibc linux-x64 — the musl and wasm variants
          // sitting next to it would only bloat the function. These resolve to
          // real directories thanks to `node-linker=hoisted` (.npmrc); through
          // pnpm's default store they are symlinks, and Vercel rejects a
          // function bundle that contains one.
          "./node_modules/@img/sharp-linux-x64/**/*",
          "./node_modules/@img/sharp-libvips-linux-x64/**/*",
        ],
      ]),
    ),
  },
  /**
   * Router cache — хуудас хооронд буцаж явахад дахин татахгүй (backlog H2).
   *
   * Next-ийн өгөгдмөл нь динамик хуудсыг 0 секунд санадаг: каталогаас барааруу
   * ороод БУЦАХАД бүхэл хуудас дахин серверээс ирдэг. Дэлгүүрийн өгөгдөл
   * (үнэ, үлдэгдэл) секунд тутам хөдөлдөггүй тул хагас минут санахад хангалттай;
   * ISR-ээр бэлдсэн статик хуудсыг 5 минут санана.
   *
   * ⚠️ ЭНЭ НЬ АДМИНД НӨХЦӨЛ ТАВЬЖ БАЙНА. Кэш нь БРАУЗАР дээрх router cache тул
   * серверийн `dynamic = "force-dynamic"` ч, route handler дотор `revalidatePath`
   * дуудсан ч түүнийг цэвэрлэхгүй. Тиймээс өгөгдөл ӨӨРЧИЛСНИЙ дараа өөр хуудас
   * руу шилждэг бүх админ урсгал `router.refresh()`-ийг `router.push()`-ийн
   * ӨМНӨ дуудах ёстой (product-form, product-edit-form, collection-form).
   * Үгүй бол оператор бараа хадгалаад/устгаад жагсаалт руу буцахад 30 секунд
   * хүртэл хуучин жагсаалт — устгасан бараа байгаа юм шиг — харагдана.
   */
  experimental: {
    staleTimes: { dynamic: 30, static: 300 },
  },
  images: {
    remotePatterns,
    /**
     * E2E (playwright.config.ts) зургийг шахахгүй, `public/` болон seed
     * URL-аас шууд ачаална. `next start`-ын өөрийн optimizer CI дээр
     * `/_next/image?url=/hero-mobile-*.webp` хүсэлтэд хааяа хариу өгөхгүй
     * гацдаг. Тэгэхээр `load` event ирэхгүй, `page.goto` 30 секундэд унадаг.
     * Retry бүр мөн л гацсан тэр сервер рүү очдог тул гараар rerun хийх
     * хэрэг гардаг байв. Prod дээр `/_next/image`-ийг Vercel-ийн үйлчилгээ
     * боловсруулдаг тул энэ замыг e2e-д шалгах шаардлагагүй.
     */
    unoptimized: process.env.E2E_UNOPTIMIZED_IMAGES === "1",
    // Зөвхөн локал Supabase-тай үед — dev/prod-ийн хост нь *.supabase.co.
    dangerouslyAllowLocalIP: localSupabase,
    /**
     * Vercel bills a transformation on every cache MISS/STALE, so the knobs
     * below all aim at fewer variants and longer-lived cache entries.
     */
    // Product images live at UUID paths and never change in place, so a
    // month-long TTL is safe. (Default is 4 hours — each image would be
    // re-transformed ~180×/month.)
    minimumCacheTTL: 2678400, // 31 days
    // Uploads are normalised to a 1600px master (process-image.ts), so the
    // default list's 1920/2048/3840 entries all produce the same 1600px
    // output under three different cache keys. 1320 covers the 652px
    // gallery slot at 2× DPR, 1600 is the source bound.
    deviceSizes: [640, 750, 828, 1080, 1320, 1600],
    // One format, one quality — each extra value multiplies transformations.
    formats: ["image/webp"],
    qualities: [75],
  },
};

// Source-map upload runs only when SENTRY_AUTH_TOKEN + org/project env are set
// (CI/Vercel); local builds skip it silently.
//
// `tunnelRoute` байхгүй (санаатай): browser-ийн event бүр cache-гүй function
// дуудлага болж (7 хоногт ~40K) Vercel-ийн зардал нэмдэг байсан. Хариуд нь
// ad-blocker-тай хэрэглэгчийн client алдаа `*.ingest.sentry.io` руу хүрэхгүй
// байж болно — серверийн алдаа (route, RSC, cron) үүнд хамаарахгүй.
const sentryConfig = withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  silent: true,
  telemetry: false,
});

/**
 * Sentry-ийн trace meta tag-ийг ISR хуудаснаас хасна.
 *
 * `withSentryConfig` нь Next-ийн `experimental.clientTraceMetadata`-д
 * `baggage`, `sentry-trace`-г нөхцөлгүй нэмдэг (унтраах option байхгүй,
 * @sentry/nextjs 10.x). Next тэдгээрийг render бүрт `<head>`-д санамсаргүй
 * trace id-тай `<meta>` болгож бичдэг тул ISR-ийн HTML дахин үүсгэлт бүрт
 * өөр гарч, ижил агуулга Vercel кэшэд дахин бичигддэг.
 *
 * Алдагдах зүйл: browser-ийн pageload trace серверийн trace-тэй холбогдохгүй
 * (distributed tracing). Алдаа барих (`captureException`, `onRequestError`)
 * болон тус тусын tracing хэвээр.
 */
const SENTRY_TRACE_META = new Set(["baggage", "sentry-trace"]);
const traceMetadata = (
  sentryConfig.experimental?.clientTraceMetadata ?? []
).filter((key) => !SENTRY_TRACE_META.has(key));

export default {
  ...sentryConfig,
  experimental: {
    ...sentryConfig.experimental,
    clientTraceMetadata: traceMetadata.length ? traceMetadata : undefined,
  },
} satisfies NextConfig;
