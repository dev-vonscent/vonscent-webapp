"use client";

import Image from "next/image";
import { useFeatureFlag } from "@/components/feature-flags";
import type { ProductImage } from "@/lib/types";

const SIZES =
  "(max-width: 768px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 25vw, (max-width: 1536px) 20vw, 280px";

/**
 * Барааны картын зураг. Туг `packshot_cutout` нээлттэй, cutout байвал
 * тунгалаг сав нэг өнгийн фон (`bg-packshot`) дээр — `normalizePackshot`
 * аль хэдийн 4:5 canvas-д ёроолоор нь тэгшилсэн тул `object-contain`-оор
 * бүтэн картыг дүүргэнэ. Эс бөгөөс хуучин packshot (`object-cover`).
 *
 * Client component: `useFeatureFlag` нь root layout-ийн context-оос уншдаг тул
 * ISR хуудасны render тогтмол (cookie, санамсаргүй утга байхгүй).
 */
export function ProductCardImage({
  image,
  alt,
  eager,
}: {
  image: ProductImage;
  alt: string;
  eager?: boolean;
}) {
  const cutoutOn = useFeatureFlag("packshot_cutout");
  const cutout = cutoutOn ? image.cutoutUrl : null;

  if (cutout) {
    return (
      <>
        <div aria-hidden className="bg-packshot absolute inset-0 -z-10" />
        <Image
          src={cutout}
          alt={alt}
          fill
          loading={eager ? "eager" : undefined}
          sizes={SIZES}
          data-cutout=""
          className="object-contain transition-transform duration-700 ease-[cubic-bezier(.16,1,.3,1)] group-hover:-translate-y-3 group-hover:-rotate-3 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 motion-reduce:group-hover:rotate-0"
        />
      </>
    );
  }

  return (
    <Image
      src={image.url}
      alt={alt}
      fill
      loading={eager ? "eager" : undefined}
      sizes={SIZES}
      className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
    />
  );
}
