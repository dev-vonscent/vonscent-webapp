"use client";

import Image from "next/image";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useFeatureFlag } from "@/components/feature-flags";
import {
  STORE_NAV_PRIMARY,
  STORE_NAV_SECONDARY,
} from "@/components/shared/store-nav";
import { EXTRA_SECTION } from "@/features/extras/lib/sections";
import { cn } from "@/lib/utils";

interface TypeLink {
  href: string;
  title: string;
  /**
   * Нэг хэв маягтай тунгалаг дүрс (`public/type-*.webp`, 192px) — монохром
   * 3D, ирмэгийн гэрэлтэй тул цайвар, хар theme аль алинд тод. Хүйсний хар
   * цагаан фото картуудтай нэг гэр бүл.
   */
  image: string;
}

/** Ганц нүдтэй үеийн тайлбар — цэсний `hint`-тэй нэг эх сурвалж. */
const NAV_HINT = new Map(
  [...STORE_NAV_PRIMARY, ...STORE_NAV_SECONDARY].map((i) => [i.href, i.hint]),
);

/** Tailwind статик класс шаарддаг тул нүдний тоогоор. */
const COLS: Record<number, string> = {
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
};

/**
 * Хүйсний товчлолын доорх «бусад төрлийн бараа» мөр — ЗӨВХӨН УТСАН ДЭЭР
 * (`HomeShortcuts`-ийн дотор). Хүйс нь үнэртний шүүлтүүр, харин багц, шил,
 * хэрэгсэл нь тусдаа төрөл тул нэг мөрөнд холихгүй — эс бөгөөс «Дагалдах
 * хэрэгсэл» хүйсний нэг сонголт мэт уншигдана. Утасны доод цэсэнд байр
 * байхгүй тул «Бүтэн шил», «Нэмэлт бараа»-г хэрэглэгч эндээс олно
 * (extras-shop-plan §19.1; Baymard: үндсэн ангиллын 30–40%-ийг нүүрэнд).
 *
 * Дүрс дээр, нэр доор (ангиллын мөр). Ганц нүд үлдвэл (жишээ нь зөвхөн
 * `gift_cards` нээлттэй) торонд ганцаардсан дүрс биш — бүтэн өргөнтэй хэвтээ
 * мөр (`SingleTypeLink`). Эс бөгөөс тэр хуудас руу утасны нүүрнээс орох зам
 * алга болдог. Бүх туг хаалттай бол мөр гарахгүй.
 * Намхан: «Эрэлттэй» эхний дэлгэцэд багтах ёстой (e2e home.spec.ts).
 */
export function HomeTypeLinks() {
  const extrasOn = useFeatureFlag("extras_shop");
  const giftCardsOn = useFeatureFlag("gift_cards");
  // «Бэлэн багц» энд байхгүй — утасны доод цэсэнд байнга харагддаг (2026-12).
  const links: TypeLink[] = [
    ...(extrasOn
      ? [
          {
            href: EXTRA_SECTION.bottles.href,
            title: EXTRA_SECTION.bottles.title,
            image: "/type-bottles.webp",
          },
          {
            href: EXTRA_SECTION.extras.href,
            title: EXTRA_SECTION.extras.title,
            image: "/type-accessories.webp",
          },
        ]
      : []),
    ...(giftCardsOn
      ? [
          {
            href: "/gift-cards",
            title: "Бэлгийн карт",
            image: "/type-gift-cards.webp",
          },
        ]
      : []),
  ];

  // Бүх туг хаалттай үед мөр бүхэлдээ нуугдана. Шинэ төрөл өөрийн тугтай
  // нэмэгдэхэд нүд нэмэгдэнэ.
  if (links.length === 0) return null;
  if (links.length === 1) return <SingleTypeLink link={links[0]} />;

  return (
    <ul className={cn("mt-8 grid gap-2", COLS[links.length] ?? "grid-cols-4")}>
      {links.map((l) => (
        <li key={l.href}>
          <Link
            href={l.href}
            // Дэвсгэргүй — тунгалаг дүрс хуудсан дээр шууд (хүйсний фото
            // картуудаас ялгарна). Дарах талбай нь padding-аар ≥44px.
            className="flex h-full flex-col items-center gap-1 rounded-2xl px-1 py-1.5 text-center transition-opacity select-none [-webkit-touch-callout:none] active:opacity-60"
          >
            {/* 3 нүд — дээрх хүйсний 3 карттай нэг баганад; дүрс томоор. */}
            <span className="relative size-16 shrink-0">
              <Image
                src={l.image}
                alt=""
                fill
                sizes="64px"
                draggable={false}
                className="object-contain"
              />
            </span>
            <span className="min-w-0 text-sm/tight font-semibold text-balance">
              {l.title}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Ганц төрөл үлдсэн үеийн хэвтээ мөр: дүрс зүүн, нэр + тайлбар, сум баруун.
 * Торон дахь ганц нүднээс намхан (≈64px) тул «Эрэлттэй»-г доош түлхэхгүй.
 */
function SingleTypeLink({ link }: { link: TypeLink }) {
  const hint = NAV_HINT.get(link.href);
  return (
    <Link
      href={link.href}
      className="bg-card mt-6 flex items-center gap-3 rounded-2xl border px-3 py-2 transition-opacity select-none [-webkit-touch-callout:none] active:opacity-60"
    >
      <span className="relative size-12 shrink-0">
        <Image
          src={link.image}
          alt=""
          fill
          sizes="48px"
          draggable={false}
          className="object-contain"
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm/tight font-semibold">{link.title}</span>
        {hint && (
          <span className="text-muted-foreground truncate text-xs">{hint}</span>
        )}
      </span>
      <ChevronRight
        aria-hidden
        className="text-muted-foreground size-4 shrink-0"
      />
    </Link>
  );
}
