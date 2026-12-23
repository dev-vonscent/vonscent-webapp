import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, ChevronRight, CircleAlert, Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { JsonLd, breadcrumbJsonLd } from "@/components/shared/json-ld";
import {
  ExtraGallery,
  VariantImageProvider,
} from "@/features/extras/components/variant-image";
import { getBottlesFor, getShopExtra } from "@/features/extras/api";
import { BottleList } from "@/features/extras/components/product-extras";
import { ExtraPurchase } from "@/features/extras/components/extra-purchase";
import { bottleKind } from "@/features/extras/lib/bottle-kind";
import { LeftoverMeter } from "@/features/extras/components/leftover-meter";
import { ML_SIZES, SUPPORT_PHONE } from "@/lib/constants";
import { getSocialSettings } from "@/features/content/api";
import { conditionBadges } from "@/features/extras/lib/condition";
import {
  EXTRAS_TAB_LABEL,
  EXTRA_SECTION,
  extraSection,
  extrasTab,
  extrasTabHref,
} from "@/features/extras/lib/sections";
import {
  bottleSizeText,
  eyebrowText,
  repeatsName,
} from "@/features/extras/lib/display";
import { NoteColumn } from "@/features/products/components/note-column";
import { ProductInfoRows } from "@/features/products/components/product-info-rows";
import { getProductPageBySlug } from "@/features/products/api";
import { NoteTiers } from "@/features/notes/components/note-tiers";
import { getNoteImages } from "@/features/notes/server";
import { getScentFamilyLabels } from "@/features/taxonomy/api";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { formatPrice } from "@/lib/format";
import { isCutoutUrl } from "@/lib/packshot";
import { pageMetadata } from "@/lib/seo";

/**
 * ISR 1 цаг — үнэртний хуудастай ижил (cookie-гүй client). Захиалга энэ
 * slug-ийг `stockScopeForOrder()`-ээр цэвэрлэнэ, админы бичилт
 * `revalidatePublic()`.
 */
export const revalidate = 3600;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  if (!(await isFeatureEnabled("extras_shop"))) return {};
  const { slug } = await params;
  const extra = await getShopExtra(slug);
  if (!extra) return { title: "Бараа олдсонгүй" };
  const { card } = extra;
  return {
    title: card.leftover
      ? `${card.name} — ${card.leftover.brand}`
      : `${card.name} — ${card.categoryName}`,
    description: (
      extra.description ||
      `${card.categoryName} — ${formatPrice(card.fromPrice)}-өөс. vonscent.mn`
    ).slice(0, 160),
    ...pageMetadata(`/extras/${card.slug}`),
  };
}

/**
 * Нэмэлт барааны хуудас (extras-shop-plan §9): галерей, хувилбар, үнэ,
 * «Сагсанд нэмэх». Үлдэгдэлтэй шил нь ганц ширхэг — эх үнэртний хуудас руу
 * холбоостой. Туг `extras_shop` хаалттай бол 404.
 */
export default async function ExtraPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  if (!(await isFeatureEnabled("extras_shop"))) notFound();
  const { slug } = await params;
  const extra = await getShopExtra(slug);
  if (!extra) notFound();
  const { card } = extra;
  const leftover = card.leftover;
  const size = bottleSizeText(card);
  const kind = bottleKind(card.categorySlug, card.mode);
  // «Энэ үнэрийн бусад шил» (клиент, 2026-11-10): хоосон шилийг харж буй
  // хүнд бүтэн / үлдэгдэлтэй нь — бодит сонголт. Дагалдах хэрэгсэлд юу ч
  // санал болгохгүй: бараа цөөн, бүгд «Нэмэлт бараа»-ны эхний табад, бэлгийн
  // савыг төлбөрийн хуудасны «Бэлгийн боодол» асууна (хуучин «Хамт авдаг»).
  const otherBottles =
    kind && extra.productId
      ? (await getBottlesFor(extra.productId)).filter((b) => b.id !== card.id)
      : [];
  // Хувилбарын зураг (5ml шприц, жижиг хайрцаг) галерейд байх ёстой —
  // эс бөгөөс хувилбар сонгоход галерей шилжих зураггүй.
  const ownImages = [
    ...new Set([
      ...extra.images,
      ...extra.variants.flatMap((v) => (v.imageUrl ? [v.imageUrl] : [])),
    ]),
  ];
  const eyebrow = eyebrowText(card);
  // Эх үнэртэн (0159): хоосон шилэнд холбоос л — дотор нь үнэртэн байхгүй
  // тул ноот, тайлбар хамаагүй. Бүтэн / үлдэгдэлтэй шилэнд бүгд.
  // Breadcrumb (2026-12 UX): Нүүр › Бүтэн шил › Нэр,
  // Нүүр › Нэмэлт бараа › Хоосон шил › Нэр (таб бүр өөрийн хаягтай).
  const section = EXTRA_SECTION[extraSection(card)];
  const tab = extrasTab(card);
  const groupCrumb = tab
    ? { name: EXTRAS_TAB_LABEL[tab], href: extrasTabHref(tab) }
    : null;
  const perfume = extra.perfume;
  // Каталогт байхгүй бүтэн үнэртэн (0230): брэнд, мэдээлэл, нотыг админ
  // өөрөө бичсэн — каталогийн үнэртнийхтэй ижил хэлбэрээр харуулна.
  const ownScent = !perfume && kind === "sealed" ? extra.scent : null;
  const notes =
    perfume && kind && kind !== "empty"
      ? {
          top: perfume.notesTop,
          heart: perfume.notesHeart,
          base: perfume.notesBase,
        }
      : ownScent
        ? {
            top: ownScent.notesTop,
            heart: ownScent.notesHeart,
            base: ownScent.notesBase,
          }
        : null;
  const scent = notes
    ? {
        hasNotes: notes.top.length + notes.heart.length + notes.base.length > 0,
      }
    : null;
  // Бүтэн / үлдэгдэлтэй шил: дотор нь үнэртэн бий — барааны хуудастай ижил
  // нотын зураг (`note_images`) ба «Үнэртний мэдээлэл» (төрөл, хүйс, барилт,
  // тархалт, улирал…). Хоосон шилэнд хамаагүй (`scent` null). Аль нэгийг нь
  // уншиж чадахгүй бол хуудсыг унагахгүй — хуучин текст нот л.
  // Анхааруулгын «Facebook, Instagram, утас» холбоос (шприц г.м.).
  const social = card.notice
    ? await getSocialSettings().catch(() => null)
    : null;
  const contacts = {
    facebook: social?.facebook,
    instagram: social?.instagram,
    phone: social?.phone || SUPPORT_PHONE,
  };
  const [scentProduct, familyLabelMap, noteImages] = scent
    ? await Promise.all([
        perfume?.slug
          ? getProductPageBySlug(perfume.slug).catch(() => null)
          : Promise.resolve(null),
        getScentFamilyLabels().catch(() => ({}) as Record<string, string>),
        isFeatureEnabled("note_images").then((on) =>
          on ? getNoteImages().catch(() => null) : null,
        ),
      ])
    : [null, {} as Record<string, string>, null];
  // Хоосон шил л — бүтэн / үлдэгдэлтэй шилэнд нөхцөл чагтлагддаггүй.
  const conditions = kind === "empty" ? conditionBadges(extra.condition) : [];
  // Бүтэн / үлдэгдэлтэй шил: эх үнэртний 2 дахь зураг (нотын зураг — каталогийн
  // дүрэм: 1 = сав, 2 = нот, 3 = декантын сав) шилний зургийн дараа. Декантын
  // савны зураг (3) шилэнд хамааралгүй тул авахгүй.
  const notesImage = scentProduct?.images[1];
  const gallery = [
    // Cutout (0239) — галерей тунгалаг савыг фон дээр бүтнээр харуулна.
    ...ownImages.map((url) => ({
      url,
      alt: card.name,
      cutoutUrl: isCutoutUrl(url) ? url : null,
    })),
    ...(notesImage && !ownImages.includes(notesImage.url)
      ? [{ ...notesImage, alt: `${card.name} — үнэрийн нот` }]
      : []),
  ];
  const familyLabels = (
    scentProduct?.scentFamilies ??
    ownScent?.scentFamilies ??
    []
  ).map((f) => familyLabelMap[f] ?? f);

  return (
    <div className="mx-auto max-w-352 p-4 sm:py-8 md:px-8">
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "Нүүр", path: "" },
            { name: section.title, path: section.href },
            { name: card.name, path: `/extras/${card.slug}` },
          ]),
        ]}
      />
      <Breadcrumb aria-label="Замын мөр" className="mb-6 hidden sm:block">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/">Нүүр</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href={section.href}>{section.title}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          {groupCrumb && (
            <>
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link href={groupCrumb.href}>{groupCrumb.name}</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
            </>
          )}
          <BreadcrumbItem>
            <BreadcrumbPage>{card.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      {/* Хувилбар сонгоход галерей тэр хувилбарын зураг руу (бэлгийн сав). */}
      <VariantImageProvider>
        <div className="grid grid-cols-1 gap-0 sm:gap-10 lg:grid-cols-2 lg:items-start">
          <div className="lg:sticky lg:top-(--header-offset) lg:self-start lg:transition-[top] lg:duration-300 lg:ease-out">
            {gallery.length > 0 ? (
              <ExtraGallery images={gallery} name={card.name} />
            ) : (
              // Зураггүй бараа — desktop-д хоосон хар баганын оронд дүрс. Утсан
              // дээр нуугдана: агуулгыг дэлгэцээс доош түлхэхгүй.
              <div className="bg-secondary hidden aspect-square items-center justify-center rounded-2xl lg:flex">
                <Package
                  className="text-muted-foreground size-10"
                  aria-hidden
                />
              </div>
            )}
          </div>

          <div className="bg-background relative z-10 -mx-4 -mt-8 space-y-10 rounded-t-4xl px-4 pt-8 sm:mx-0 sm:mt-0 sm:rounded-none sm:bg-transparent sm:px-0 sm:pt-0">
            <div className="space-y-6">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 empty:hidden">
                  {!repeatsName(eyebrow, card.name) && (
                    <span className="text-muted-foreground text-sm tracking-wide uppercase">
                      {eyebrow}
                    </span>
                  )}
                  {leftover && !card.soldOut && (
                    <Badge variant="secondary">Ганц ширхэг</Badge>
                  )}
                  {/* Үнэртэй гэж андуурахаас — картын «Хоосон» chip-тэй ижил. */}
                  {kind === "empty" && (
                    <Badge variant="secondary">Хоосон шил</Badge>
                  )}
                </div>
                <h1 className="font-serif text-3xl font-semibold tracking-tight">
                  {card.name}
                </h1>
                {leftover && (
                  <LeftoverMeter
                    size="md"
                    remainingMl={leftover.remainingMl}
                    fullMl={leftover.fullMl}
                    className="pt-2"
                  />
                )}
                {size && (
                  <p className="text-muted-foreground text-sm tabular-nums">
                    Хэмжээ: {size}
                  </p>
                )}
                {conditions.length > 0 && (
                  // Хоосон шилний нөхцөл (0227) — зөвхөн хэвийн бус нь.
                  <ul
                    aria-label="Шилний нөхцөл"
                    className="flex flex-wrap gap-1.5 pt-1"
                  >
                    {conditions.map((c) => (
                      // Нэг гадаргуу — ялгаа нь дүрсээр: давуу тал ✓,
                      // дутагдал ⚠ (`warning`). Өнгөгүй хүрээтэй badge
                      // цайвар theme дээр харагдахгүй байв.
                      <li
                        key={c.label}
                        className="bg-secondary text-foreground inline-flex items-center gap-1 rounded-full py-1 pr-2.5 pl-2 text-xs font-medium"
                      >
                        {c.tone === "plus" ? (
                          <Check className="size-3.5" aria-hidden />
                        ) : (
                          <CircleAlert
                            className="text-warning size-3.5"
                            aria-hidden
                          />
                        )}
                        {c.label}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <ExtraPurchase extra={extra} contacts={contacts} couponNote />

              {/* «Бусад сонголт» — нэг үнэрийг өөр хэлбэрээр: грамаар
                  (декант) эсвэл өөр шил (бүтэн, үлдэгдэлтэй, хоосон). */}
              <BottleList
                id="extra-other-options"
                title="Бусад сонголт"
                bottles={otherBottles}
                lead={
                  perfume?.slug
                    ? {
                        href: `/products/${perfume.slug}`,
                        title: "Грамаар авах",
                        meta: `${ML_SIZES.join(", ")}ml`,
                      }
                    : undefined
                }
              />
            </div>

            {/* Энэ шил өөрөө (нөхцөл, хайрцаг) эхэнд — дараа нь доторх үнэр. */}
            {extra.description && (
              <div>
                <h2 className="mb-3 text-xl font-semibold">
                  {kind ? "Шилний тухай" : "Тайлбар"}
                </h2>
                <p className="text-muted-foreground text-sm/relaxed whitespace-pre-line">
                  {extra.description}
                </p>
              </div>
            )}

            {scent?.hasNotes && notes && (
              <div>
                <h2 className="mb-4 font-serif text-xl font-semibold">
                  Үнэрийн нот
                </h2>
                {noteImages ? (
                  <NoteTiers
                    images={noteImages}
                    tiers={[
                      { label: "Дээд нот", notes: notes.top },
                      { label: "Зүрх нот", notes: notes.heart },
                      { label: "Суурь нот", notes: notes.base },
                    ]}
                  />
                ) : (
                  <div className="bg-secondary grid grid-cols-1 gap-3 rounded-lg p-5 sm:grid-cols-3 sm:gap-4">
                    <NoteColumn title="Дээд" notes={notes.top} />
                    <NoteColumn title="Зүрх" notes={notes.heart} />
                    <NoteColumn title="Суурь" notes={notes.base} />
                  </div>
                )}
              </div>
            )}

            {/* «Үнэртний тухай» (урт тайлбар) энд БАЙХГҮЙ — шилний шийдвэрт
                нөлөөлөхгүй, үнэртний хуудсанд үгчлэн бий (critique 2026-12).
                Бүрэн мэдээлэл хэрэгтэй бол доорх холбоосоор. */}
            {scentProduct && perfume?.slug && (
              <div>
                <h2 className="mb-3 font-serif text-xl font-semibold">
                  Үнэртний мэдээлэл
                </h2>
                <div className="bg-secondary rounded-lg p-5">
                  <ProductInfoRows
                    product={scentProduct}
                    familyLabels={familyLabels}
                    showBrand={false}
                  />
                  <Link
                    href={`/products/${perfume.slug}`}
                    className="hover:text-gold-strong mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
                  >
                    Үнэртний тухай дэлгэрэнгүй
                    <ChevronRight className="size-4" aria-hidden />
                  </Link>
                </div>
              </div>
            )}
            {ownScent && (
              <div>
                <h2 className="mb-3 font-serif text-xl font-semibold">
                  Үнэртний мэдээлэл
                </h2>
                <div className="bg-secondary rounded-lg p-5">
                  <ProductInfoRows
                    product={{
                      brand: ownScent.brand,
                      concentration: ownScent.concentration,
                      gender: ownScent.gender,
                      longevity: ownScent.longevity,
                      projection: ownScent.projection,
                      sillage: ownScent.sillage,
                      originCountry: ownScent.originCountry || null,
                      releaseYear: ownScent.releaseYear,
                      seasons: ownScent.seasons,
                    }}
                    familyLabels={familyLabels}
                    showBrand={false}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </VariantImageProvider>
    </div>
  );
}
