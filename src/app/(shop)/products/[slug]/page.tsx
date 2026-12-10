import { isFeatureEnabled } from "@/lib/feature-flags";
import { getBottlesFor } from "@/features/extras/api";
import { ProductExtras } from "@/features/extras/components/product-extras";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { productSeoMeta } from "@/features/products/seo-meta";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { NoteColumn } from "@/features/products/components/note-column";
import { NoteTiers } from "@/features/notes/components/note-tiers";
import { getNoteImages } from "@/features/notes/server";
import { ProductGallery } from "@/features/products/components/product-gallery";
import { ProductPurchase } from "@/features/products/components/product-purchase";
import { ComingSoonPurchase } from "@/features/products/components/coming-soon-purchase";
import { TrackViewItem } from "@/features/products/components/track-view-item";
import { WishlistButton } from "@/features/wishlist/components/wishlist-button";
import { ProductCarousel } from "@/features/products/components/product-carousel";
import { SectionHeading } from "@/components/shared/section-heading";
import { getProductPageBySlug, getRelated } from "@/features/products/api";
import {
  JsonLd,
  breadcrumbJsonLd,
  productJsonLd,
} from "@/components/shared/json-ld";
import { getScentFamilyLabels } from "@/features/taxonomy/api";
import { ReviewSection } from "@/features/reviews/components/review-section";
import { GenderBadge } from "@/features/products/components/gender-badge";
import { SaleBadge } from "@/features/sale-events/components/sale-badge";
import {
  saleByEvent,
  salePctText,
  summarizeSale,
} from "@/features/products/sale";
import {
  GENDER_LABEL,
  RELATED_SECTION_ID,
  SEASON_LABEL,
} from "@/lib/constants";
import {
  DeliveryText,
  ReturnsText,
} from "@/components/shared/delivery-returns-text";

/**
 * ISR: public data comes from the cookie-less client, so the page is
 * cacheable. Nothing waits out this hour:
 *  - admin writes purge it via revalidatePublic();
 *  - orders / cancellations purge stock via revalidateStock();
 *  - timed sales (0166) flip at UB midnight — хямдралын хилийг
 *    `/api/cron/midnight-revalidate` барина.
 * The window is only the safety net for writes that bypass the app.
 */
export const revalidate = 3600;

// No prebuilt slugs — each page is generated on first visit, then served from
// the ISR cache. Without this, a dynamic segment renders on every request.
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductPageBySlug(slug);
  if (!product) return { title: "Бараа олдсонгүй" };
  const { title, description } = productSeoMeta(product);
  return {
    description,
    // og:image comes from the sibling opengraph-image.tsx file convention.
    // Хуваалцах карт (Messenger/FB) цэвэр нэртэй — «үнэ, ml» нь зөвхөн
    // хайлтын үр дүнд хэрэгтэй.
    ...pageMetadata(`/products/${product.slug}`, {
      title,
      ogTitle: `${product.name} — ${product.brand}`,
      ownImage: true,
    }),
  };
}

const TAG_LABEL: Record<string, string> = {
  new: "Шинэ",
  hot: "Эрэлттэй",
  sale: "Хямдралтай",
};

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getProductPageBySlug(slug);
  if (!product) notFound();

  const [extrasOn, noteImagesOn] = await Promise.all([
    isFeatureEnabled("extras_shop"),
    isFeatureEnabled("note_images"),
  ]);
  const [related, familyLabelMap, bottles, noteImages] = await Promise.all([
    getRelated(slug),
    getScentFamilyLabels(),
    // Нэмэлт бараа (0151) — туг хаалттай бол огт асуухгүй. Бэлгийн боодол
    // зөвхөн төлбөрийн хуудсанд (клиентийн засвар 2026-11-21 сл.2).
    extrasOn ? getBottlesFor(product.id) : Promise.resolve([]),
    // Нотын chip зураг (0208) — туг хаалттай бол хуучин текст.
    // Нотын толь уншиж чадахгүй бол хуудсыг унагахгүй — хуучин текст нот.
    noteImagesOn ? getNoteImages().catch(() => null) : Promise.resolve(null),
  ]);
  // Хямдралын chip (сл.10 A): үнийг арга хэмжээ тогтоож байгаа эсэх.
  const activeSizes = product.variants.filter((v) => v.isActive);
  const pageSale = summarizeSale(activeSizes);
  const pageByEvent = saleByEvent(
    activeSizes.map((v) => ({ ...v, active: true, label: v.saleLabel })),
  );
  // A family the admin deleted still shows as its slug rather than vanishing.
  const familyLabels = product.scentFamilies.map((f) => familyLabelMap[f] ?? f);

  return (
    <div className="mx-auto max-w-352 p-4 sm:py-8 md:px-8">
      <JsonLd
        data={[
          productJsonLd(product),
          breadcrumbJsonLd([
            { name: "Нүүр", path: "" },
            { name: "Каталог", path: "/catalog" },
            { name: product.name, path: `/products/${product.slug}` },
          ]),
        ]}
      />
      {/* Breadcrumb (hidden on mobile for a fuller hero image) */}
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
              <Link href="/catalog">Каталог</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{product.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="grid grid-cols-1 gap-0 max-sm:block sm:gap-10 lg:grid-cols-2 lg:items-start">
        {/* Left: gallery sticks below the header while the right column scrolls,
            and releases when the grid ends (i.e. the related section appears). */}
        {/* Утсан дээр зураг байрандаа (sticky top-0) үлдэж, доорх самбар
            түүний дээгүүр гулсаж гарна. Grid item-ийн sticky нь өөрийн
            мөрөөсөө гарахгүй тул < sm үед grid биш block (`max-sm:block`) —
            тэгвэл зураг бүх grid-ийн туршид наалдана. */}
        <div className="max-sm:sticky max-sm:top-0 lg:sticky lg:top-(--header-offset) lg:self-start lg:transition-[top] lg:duration-300 lg:ease-out">
          <ProductGallery images={product.images} name={product.name} />
        </div>

        {/* On mobile this panel slides up over the bottom of the image with a
            rounded top; resets to a plain column from sm up. Holds everything
            below the add-to-cart: notes, details and reviews. */}
        <div className="bg-background relative z-10 -mx-4 -mt-8 space-y-10 rounded-t-4xl px-4 pt-8 sm:mx-0 sm:mt-0 sm:rounded-none sm:bg-transparent sm:px-0 sm:pt-0">
          <div className="space-y-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground text-sm tracking-wide uppercase">
                  {product.brand}
                </span>
                {/* «Тун удахгүй» (0125) — захиалж болохгүй шалтгаан эхэнд. */}
                {product.comingSoon && (
                  <Badge variant="gold">Тун удахгүй</Badge>
                )}
                {/* Хямдрал: арга хэмжээнд байвал түүний тэмдэг + «~10%»,
                    зурвасны өнгөтэй (картын `SaleBadge`-тэй ижил дүрэм). */}
                <SaleBadge
                  productId={product.id}
                  onSale={product.tags.includes("sale")}
                  byEvent={pageByEvent}
                  // Гар хямдрал (сл.10 A): арга хэмжээний хувь биш, бодит хувь.
                  salePct={
                    pageByEvent ? undefined : salePctText(pageSale) || undefined
                  }
                  surface="page"
                />
                {product.tags
                  .filter((t) => t !== "sale")
                  .map((t) => (
                    <Badge key={t} variant={t}>
                      {TAG_LABEL[t]}
                    </Badge>
                  ))}
                {/* Хүйс — тагуудын хажууд нэг мөрөнд (backlog C1). */}
                <GenderBadge gender={product.gender} />
              </div>
              <div className="flex items-start justify-between gap-3">
                {/* Нэр үнээс (SizePrice lg, 32/36px) жижиг — нүд эхлээд үнэ дээр. */}
                <h1 className="font-serif text-2xl font-semibold tracking-tight">
                  {product.name}
                </h1>
                <WishlistButton
                  productId={product.id}
                  className="bg-secondary hover:bg-accent size-10 shrink-0"
                />
              </div>
            </div>

            {product.comingSoon ? (
              <ComingSoonPurchase product={product} />
            ) : (
              <ProductPurchase product={product} />
            )}
            {/* «Энэ үнэрийн шил» нь удахгүй ирэх үнэртэнд ч (хоосон шил). */}
            <ProductExtras bottles={bottles} />
            <TrackViewItem
              id={product.id}
              name={product.name}
              brand={product.brand}
              price={product.startingPrice}
            />
          </div>

          {/* Үнэрийн нот */}
          <div>
            <h2 className="mb-4 font-serif text-xl font-semibold">
              Үнэрийн нот
            </h2>
            {noteImages ? (
              <NoteTiers
                images={noteImages}
                tiers={[
                  { label: "Дээд нот", notes: product.notesTop },
                  { label: "Зүрх нот", notes: product.notesHeart },
                  { label: "Суурь нот", notes: product.notesBase },
                ]}
              />
            ) : (
              <div className="bg-secondary grid grid-cols-1 gap-3 rounded-lg p-5 sm:grid-cols-3 sm:gap-4">
                <NoteColumn title="Дээд" notes={product.notesTop} />
                <NoteColumn title="Зүрх" notes={product.notesHeart} />
                <NoteColumn title="Суурь" notes={product.notesBase} />
              </div>
            )}
          </div>

          <Accordion type="single" collapsible defaultValue="info">
            {/* Хамгийн дээр, анхдагчаар нээлттэй. */}
            <AccordionItem value="info">
              <AccordionTrigger>Барааны мэдээлэл</AccordionTrigger>
              <AccordionContent>
                <dl className="space-y-1.5">
                  <Row label="Брэнд" value={product.brand} />
                  <Row label="Төрөл" value={product.concentration} />
                  <Row label="Хүйс" value={GENDER_LABEL[product.gender]} />
                  {/* Үнэр барилт (0083) — админ гараар бичсэн үед л гарна.
                      Хоосон утгыг «мэдэгдэхгүй» болгож дүүргэхгүй: бичээгүй
                      мөр огт байхгүй нь худал баталгаанаас дээр. */}
                  {product.longevity && (
                    <Row label="Үнэр барилт" value={product.longevity} />
                  )}
                  {product.originCountry && (
                    <Row label="Гарал үүсэл" value={product.originCountry} />
                  )}
                  {product.releaseYear && (
                    <Row
                      label="Гарсан он"
                      value={String(product.releaseYear)}
                    />
                  )}
                  {familyLabels.length > 0 && (
                    <Row
                      label="Үнэрийн төрөл"
                      value={familyLabels.join(", ")}
                    />
                  )}
                  {product.seasons.length > 0 && (
                    <Row
                      label="Улирал"
                      value={product.seasons
                        .map((s) => SEASON_LABEL[s])
                        .join(", ")}
                    />
                  )}
                </dl>
              </AccordionContent>
            </AccordionItem>
            {/* Four-part description (0022). Parts the admin left blank are
                skipped rather than opening onto an empty panel. */}
            {product.description && (
              <AccordionItem value="desc">
                <AccordionTrigger>Дэлгэрэнгүй тайлбар</AccordionTrigger>
                <AccordionContent className="whitespace-pre-line">
                  {product.description}
                </AccordionContent>
              </AccordionItem>
            )}
            {product.notesDescription && (
              <AccordionItem value="notes-desc">
                <AccordionTrigger>Үнэрийн нотуудын тайлбар</AccordionTrigger>
                <AccordionContent className="whitespace-pre-line">
                  {product.notesDescription}
                </AccordionContent>
              </AccordionItem>
            )}
            {product.usageDescription && (
              <AccordionItem value="usage">
                <AccordionTrigger>Хэрэглэх нөхцөл</AccordionTrigger>
                <AccordionContent className="whitespace-pre-line">
                  {product.usageDescription}
                </AccordionContent>
              </AccordionItem>
            )}
            {/* «Хүргэлт» ба «Буцаалт» тусдаа (task 5). */}
            <AccordionItem value="ship">
              <AccordionTrigger>Хүргэлт</AccordionTrigger>
              <AccordionContent>
                <DeliveryText />
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="returns">
              <AccordionTrigger>Буцаалт</AccordionTrigger>
              <AccordionContent>
                <ReturnsText />
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </div>

      {/* Үнэлгээ — бүтэн өргөнөөр. Барааны хоёр баганат grid-ийн ДОТОР байхад
          карт бүр ~100px өргөнтэй болж, багана нь төгсгөлгүй сунаж «Төстэй
          бараа»-г дэлгэцээс шахаж гаргадаг байсан. */}
      {/* «Тун удахгүй» ус хэнд ч хүрээгүй — үнэлэх зүйлгүй, сервер ч
          сэтгэгдэл хүлээж авахгүй (api/reviews). */}
      {!product.comingSoon && (
        <section className="mt-16">
          <ReviewSection
            target={{ kind: "product", id: product.id }}
            path={`/products/${product.slug}`}
            ratingAvg={product.ratingAvg}
          />
        </section>
      )}

      {related.length > 0 && (
        <section id={RELATED_SECTION_ID} className="mt-16">
          <SectionHeading title="Төстэй бараа" />
          <ProductCarousel products={related} />
        </section>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
