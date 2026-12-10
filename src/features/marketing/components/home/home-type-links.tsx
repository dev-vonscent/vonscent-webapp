"use client";

import Image from "next/image";
import Link from "next/link";
import { useFeatureFlag } from "@/components/feature-flags";
import { cn } from "@/lib/utils";
import { EXTRA_SECTION } from "@/features/extras/lib/sections";

/** Tailwind статик класс шаарддаг тул нүдний тоогоор (хэвтээ хавтан). */
const COLS: Record<number, string> = {
  2: "grid-cols-2",
  3: "grid-cols-3",
};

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

/**
 * Хүйсний товчлолын доорх «бусад төрлийн бараа» мөр — ЗӨВХӨН УТСАН ДЭЭР
 * (`HomeShortcuts`-ийн дотор). Хүйс нь үнэртний шүүлтүүр, харин багц, шил,
 * хэрэгсэл нь тусдаа төрөл тул нэг мөрөнд холихгүй — эс бөгөөс «Дагалдах
 * хэрэгсэл» хүйсний нэг сонголт мэт уншигдана. Утасны доод цэсэнд байр
 * байхгүй тул «Үнэртний шил», «Дагалдах хэрэгсэл»-ийг хэрэглэгч эндээс олно
 * (extras-shop-plan §19.1; Baymard: үндсэн ангиллын 30–40%-ийг нүүрэнд).
 *
 * Дүрс дээр, нэр доор (ангиллын мөр) — 4–5 нүд болсон ч багтана. Хоёроос
 * цөөн нүдтэй (туг хаалттай) бол мөр гарахгүй.
 * Намхан: «Эрэлттэй» эхний дэлгэцэд багтах ёстой (e2e home.spec.ts).
 */
export function HomeTypeLinks() {
  const extrasOn = useFeatureFlag("extras_shop");
  const giftCardsOn = useFeatureFlag("gift_cards");
  const links: TypeLink[] = [
    {
      href: "/collections",
      title: "Бэлэн багц",
      image: "/type-collections.webp",
    },
    ...(extrasOn
      ? [
          {
            href: EXTRA_SECTION.bottles.href,
            title: EXTRA_SECTION.bottles.title,
            image: "/type-bottles.webp",
          },
          {
            href: EXTRA_SECTION.accessories.href,
            title: EXTRA_SECTION.accessories.title,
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

  // Туг хаалттай үед мөр бүхэлдээ нуугдана — prod өмнөхтэйгээ яг ижил
  // (main дээр энэ мөр байгаагүй). Ганц «Бэлэн багц» нүд үлдээхгүй.
  // Шинэ төрөл (бэлгийн карт г.м.) өөрийн тугтай нэмэгдэхэд нүд нэмэгдэнэ.
  if (links.length < 2) return null;

  // 4 нүд: дүрс дээр, нэр доор — нэг мөрөнд багтана. Цөөн (2–3, нэмэлт
  // бараа хаалттай) үед тэр хэлбэр мөрийг дүүргэж чадахгүй: багана хуваавал
  // дүрс хоорондоо хэт холддог, голловол хажууд хоосон зай үлддэг. Тиймээс
  // дүрс зүүнд, нэр баруунд хэвтээ хавтан болгож мөрийг бүтнээр дүүргэнэ.
  const compact = links.length >= 4;

  return (
    <ul
      className={cn(
        "grid gap-2",
        // Хавтан нь хүйсний зурагтай нэг блок — тэдний хоорондын зайтай ижил.
        compact ? "mt-8 grid-cols-4" : `mt-2 ${COLS[links.length]}`,
      )}
    >
      {links.map((l) => (
        <li key={l.href} className="min-w-0">
          <Link
            href={l.href}
            className={cn(
              "flex h-full rounded-2xl transition-opacity select-none [-webkit-touch-callout:none] active:opacity-60",
              compact
                ? // Дэвсгэргүй — тунгалаг дүрс хуудсан дээр шууд (хүйсний
                  // фото картуудаас ялгарна). Дарах талбай padding-аар ≥44px.
                  "flex-col items-center gap-1 px-1 py-1.5 text-center"
                : // Хүйсний хар цагаан фото картуудтай нэг гэр бүл: theme-ээс
                  // үл хамааран бараан хавтан, цагаан бичиг (фото дэвсгэртэй
                  // ижил өнгө, PhotoTile-ийн black/white-тай адил). Theme-ийн
                  // саарал (secondary) нь хар фотоны дэргэд салангид харагддаг.
                  // Агуулга голдоо — дүрс ирмэгт наалдаж, хажууд хоосон зай
                  // үлдэхээс сэргийлнэ.
                  "items-center justify-center gap-2 bg-neutral-900 px-3 py-2 text-white",
            )}
          >
            <span
              className={cn(
                "relative shrink-0",
                compact ? "size-12" : "size-10",
              )}
            >
              <Image
                src={l.image}
                alt=""
                fill
                sizes="48px"
                draggable={false}
                className="object-contain"
              />
            </span>
            <span
              className={cn(
                "min-w-0 font-semibold text-balance",
                compact ? "text-xs/tight" : "text-sm/tight",
              )}
            >
              {l.title}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
