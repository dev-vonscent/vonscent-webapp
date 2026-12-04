"use client";

import * as React from "react";
import Image from "next/image";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";
import Lightbox from "yet-another-react-lightbox";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import Thumbnails from "yet-another-react-lightbox/plugins/thumbnails";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/thumbnails.css";
import { cn } from "@/lib/utils";
import { useFeatureFlag } from "@/components/feature-flags";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import type { ProductImage } from "@/lib/types";
import { GALLERY_AUTOPLAY } from "./gallery-autoplay";

/**
 * Product gallery on one Embla instance for every breakpoint: full-bleed
 * swipe carousel on mobile (dots), framed carousel + thumbnail strip on
 * desktop. Tapping an image opens a zoomable lightbox (roadmap Phase 2).
 */
export function ProductGallery({
  images,
  name,
  bleed = true,
  focus = null,
}: {
  images: ProductImage[];
  name: string;
  /**
   * Энэ зураг руу гүйлгэнэ (нэмэлт барааны хувилбар сонгоход). `n` өөрчлөгдөх
   * бүрд — ижил зургийг дахин хүссэн ч.
   */
  focus?: { url: string; n: number } | null;
  /**
   * Утсан дээр толгойн доогуур бүтэн өргөнөөр (барааны хуудас). `false` нь
   * бүх дэлгэцэнд хүрээтэй — багцын хуудас шиг доороос нь самбар гулсдаггүй
   * хуудсанд.
   */
  bleed?: boolean;
}) {
  const many = images.length > 1;
  // Туг `packshot_cutout`: cutout-тай зургийг (үндсэн зураг) тунгалаг сав +
  // `bg-packshot` фоноор. `img.url` нь таних түлхүүр хэвээр (`focus`).
  const cutoutOn = useFeatureFlag("packshot_cutout");
  const srcOf = (img: ProductImage) => (cutoutOn && img.cutoutUrl) || img.url;
  const isCutout = (img: ProductImage) => cutoutOn && !!img.cutoutUrl;
  const anyCutout = images.some(isCutout);
  const reducedMotion = usePrefersReducedMotion();
  // Санаатай сонголтын дараа autoplay-г plugin-ээр нь хасна: `stop()` хангалтгүй,
  // учир нь plugin дараагийн mouseleave / focusout, эсвэл resize-ийн reInit
  // дээр өөрөө дахин эхэлдэг (gallery-autoplay.ts). Plugin солих нь reInit
  // хийдэг тул гүйлгэлт ДУУССАНЫ дараа (`settle`) — эс бөгөөс дарсан зураг
  // руу гулсах хөдөлгөөн нь тасарч үсэрнэ.
  const [userStopped, setUserStopped] = React.useState(false);
  const stopOnSettle = React.useRef(false);
  const [emblaRef, emblaApi] = useEmblaCarousel(
    { loop: many, watchDrag: many },
    many && !reducedMotion && !userStopped ? [Autoplay(GALLERY_AUTOPLAY)] : [],
  );
  const [active, setActive] = React.useState(0);
  const [lightboxAt, setLightboxAt] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (!emblaApi) return;
    const onSelect = () => setActive(emblaApi.selectedScrollSnap());
    const onSettle = () => {
      if (stopOnSettle.current) setUserStopped(true);
    };
    emblaApi.on("select", onSelect);
    emblaApi.on("settle", onSettle);
    return () => {
      emblaApi.off("select", onSelect);
      emblaApi.off("settle", onSettle);
    };
  }, [emblaApi]);

  // Any deliberate pick stops autoplay for good so we never yank the image
  // out from under someone who is looking at a specific shot.
  function pick(i: number) {
    if (!emblaApi) return;
    emblaApi.plugins().autoplay?.stop();
    // Одоо харагдаж буйг дарвал гүйлгэлт (тиймээс `settle`) байхгүй.
    if (i === emblaApi.selectedScrollSnap()) setUserStopped(true);
    else stopOnSettle.current = true;
    emblaApi.scrollTo(i);
  }

  // Хувилбар сонгосон нь санаатай сонголт — autoplay зогсоно.
  const focusIndex = focus
    ? images.findIndex((img) => img.url === focus.url)
    : -1;
  const focusN = focus?.n;
  React.useEffect(() => {
    if (!emblaApi || focusIndex < 0) return;
    emblaApi.plugins().autoplay?.stop();
    if (focusIndex === emblaApi.selectedScrollSnap()) setUserStopped(true);
    else stopOnSettle.current = true;
    emblaApi.scrollTo(focusIndex);
  }, [emblaApi, focusIndex, focusN]);

  function openLightbox(i: number) {
    emblaApi?.plugins().autoplay?.stop();
    setUserStopped(true);
    setLightboxAt(i);
  }

  if (images.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      {/* Mobile: full-bleed under the transparent header (-mx-4 cancels the
          page's px-4; -mt-20 = h-16 header + py-4 wrapper). Desktop: framed. */}
      <div className={cn("relative", bleed && "-mx-4 -mt-20 sm:mx-0 sm:mt-0")}>
        <div
          ref={emblaRef}
          className={cn(
            "overflow-hidden sm:rounded-2xl sm:bg-none",
            !bleed && "rounded-2xl",
          )}
          role="group"
          aria-roledescription="carousel"
          aria-label={`${name} — зургууд`}
        >
          <div className="flex">
            {images.map((img, i) => (
              <button
                key={i}
                type="button"
                onClick={() => openLightbox(i)}
                aria-label={`${name} — зураг ${i + 1} томруулах`}
                // Харагдахгүй слайдууд DOM-д үлддэг тул Tab нь дэлгэцэн дээр
                // байхгүй товчнууд дээр очиж, дэлгэц уншигч бүх зургийг
                // дараалуулан уншдаг байв.
                aria-hidden={i !== active}
                tabIndex={i === active ? undefined : -1}
                className="relative aspect-4/5 min-w-0 flex-[0_0_100%] cursor-zoom-in bg-none sm:aspect-square"
              >
                <Image
                  src={srcOf(img)}
                  alt={img.alt || `${name} ${i + 1}`}
                  fill
                  priority={i === 0}
                  sizes="(max-width: 1024px) 100vw, (max-width: 1408px) 50vw, 652px"
                  // Савны зураг дөрвөлжин — утасны 4:5 слайдад cover нь хоёр
                  // талыг нь тайрдаг тул бүтнээр, зургийнхаа цагаан дэвсгэр дээр.
                  className={
                    isCutout(img)
                      ? "bg-packshot object-contain"
                      : img.contain
                        ? "bg-white object-contain"
                        : "object-cover"
                  }
                />
              </button>
            ))}
          </div>
        </div>

        {many && (
          <div
            className={cn(
              "bg-secondary/70 absolute left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full px-2.5 py-1.5 backdrop-blur sm:hidden",
              // Доороос гулсдаг самбарын ирмэгээс дээш — хүрээтэй үед хэрэггүй.
              bleed ? "bottom-14" : "bottom-3",
            )}
          >
            {images.map((_, i) => (
              <button
                key={i}
                onClick={() => pick(i)}
                aria-label={`Зураг ${i + 1}`}
                aria-current={i === active ? "true" : undefined}
                className={cn(
                  "relative h-1.5 rounded-full transition-all before:absolute before:top-1/2 before:left-1/2 before:h-11 before:w-6 before:-translate-1/2 before:content-['']",
                  i === active
                    ? "bg-foreground w-6"
                    : "bg-muted-foreground/60 w-1.5",
                )}
              />
            ))}
          </div>
        )}
      </div>

      {/* Слайд солигдохыг чимээгүй зарлах — DOM-д урьдчилан байх ёстой. */}
      <div aria-live="polite" aria-atomic className="sr-only">
        {many ? `Зураг ${active + 1} / ${images.length}` : ""}
      </div>

      {/* Desktop thumbnail strip */}
      {many && (
        <div className="no-scrollbar mt-0 hidden gap-3 overflow-x-auto p-0.5 sm:flex">
          {images.map((img, i) => (
            <button
              key={i}
              onClick={() => pick(i)}
              className={cn(
                "bg-muted relative size-20 shrink-0 overflow-hidden rounded-xl transition-all",
                i === active
                  ? "ring-foreground ring-2"
                  : "opacity-60 hover:opacity-100",
              )}
              aria-label={`Зураг ${i + 1}`}
              // Идэвхтэйг зөвхөн ring-ээр хэлдэг байсан — өнгө/хүрээ нь
              // дэлгэц уншигчид хүрдэггүй (WCAG 1.4.1).
              aria-current={i === active ? "true" : undefined}
            >
              <Image
                src={srcOf(img)}
                alt={img.alt || `${name} ${i + 1}`}
                fill
                sizes="80px"
                className={
                  isCutout(img) ? "bg-packshot object-contain" : "object-cover"
                }
              />
            </button>
          ))}
        </div>
      )}

      <Lightbox
        open={lightboxAt !== null}
        close={() => setLightboxAt(null)}
        index={lightboxAt ?? 0}
        slides={images.map((img, i) => ({
          src: srcOf(img),
          alt: img.alt || `${name} ${i + 1}`,
        }))}
        // Тунгалаг сав хар фон дээр (ялангуяа хар шил) уусдаг тул картын фон
        // (globals.css `.yarl-packshot`).
        className={anyCutout ? "yarl-packshot" : undefined}
        plugins={many ? [Zoom, Thumbnails] : [Zoom]}
        carousel={{ finite: !many }}
        render={
          many ? undefined : { buttonPrev: () => null, buttonNext: () => null }
        }
        zoom={{ maxZoomPixelRatio: 3 }}
      />
    </div>
  );
}
