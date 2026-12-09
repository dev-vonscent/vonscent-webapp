import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SideImage } from "@/components/shared/side-image";
import { getMenuPerks } from "@/features/content/api";
import { QUIZ_QUESTIONS } from "@/features/quiz/questions";
import { ML_SIZES } from "@/lib/constants";
import { cn } from "@/lib/utils";

/** Хүйсийн асуулт + бусад асуултууд (scent-quiz.tsx-тэй ижил тоо). */
const QUIZ_STEPS = 1 + QUIZ_QUESTIONS.length;

type IntentCard = {
  index: string;
  eyebrow: string;
  /** `\n` — утсан дээр тэнд мөр таслана (desktop-д энгийн зай). */
  title: string;
  body: string;
  /** `sale` — хямдралын chip, барааны картын хувьтай ижил `bg-sale`. */
  meta: { label: string; sale?: boolean }[];
  cta: string;
  href: string;
  image: string;
  /** Утсан дээрх хэвтээ тайралтад гол объектыг голд нь барина. */
  imagePosition: string;
};

/**
 * `pct` — өөрийн багцын хямдрал (Админ → Тохиргоо → `customDiscountPct`).
 * Текстэд шууд «5%» бичвэл админ өөрчлөхөд хуучирна; 0 (хаалттай) бол
 * хувь огт дурдахгүй.
 */
const cardsFor = (pct: number): IntentCard[] => [
  {
    index: "01",
    eyebrow: "Хялбар тест",
    title: "Өөрт тохирох үнэртнээ\nолоорой",
    body: "Ямар үнэртэй ус сонгохоо мэдэхгүй байна уу? Хэдхэн асуултад хариулахад л болно",
    meta: [{ label: `${QUIZ_STEPS} асуулт` }, { label: "30 секунд" }],
    cta: "Эхлэх",
    href: "/quiz",
    image: "/quiz-side.webp",
    imagePosition: "object-[50%_40%]",
  },
  {
    index: "02",
    eyebrow: "Илүү хямдаар турш",
    title: "Сонирхсон үнэртнүүдээрээ багц үүсгэх",
    body:
      pct > 0
        ? `4 ба түүнээс дээш төрлийн үнэртэн сонгоод нийт үнээсээ ${pct}% хямд аваарай`
        : "4 ба түүнээс дээш төрлийн үнэртэн сонгоод өөрийн багцаа үүсгээрэй",
    meta: [
      { label: "4+ үнэртэн" },
      pct > 0
        ? { label: `${pct}% хямд`, sale: true }
        : { label: `${ML_SIZES[0]}–${ML_SIZES[ML_SIZES.length - 1]} мл` },
    ],
    cta: "Багц үүсгэх",
    href: "/collections/build",
    image: "/collection.webp",
    imagePosition: "object-[50%_25%]",
  },
];

/**
 * Quiz ба багц үүсгэх — нүүрний хоёр «зам». Хоёр карт НЭГ бүтэцтэй (текст
 * зүүн, зураг баруун), тиймээс зэрэгцэхэд текстүүд нэг шугамаас эхэлж,
 * зургууд нэг хэмнэлээр давтагдана. Зураг нь padding-гүй, картын ирмэгт
 * тулна (булангийг картын `overflow-hidden rounded-2xl` тайрна) —
 * gradient-ээр уусгахын оронд (design.md) цул ирмэгтэй.
 *
 * CTA нь саарал, hover дээр л цагаан болно — хуудсанд байнгын цагаан товч
 * ганц (hero) байх дүрэм (globals.css `--cta`).
 *
 * Карт бүхэлдээ дарагдана: CTA холбоосын `after:` давхарга картыг бүрхэнэ
 * (stretched link), тиймээс холбоосын нэр богино «Эхлэх» хэвээр, дотор нь
 * давхар интерактив элемент үүсэхгүй.
 *
 * Утсан дээр (`< md`) карт нягт мөр болно: картын өндрөөр зураг + гарчиг +
 * meta + сум. Тайлбар нуугдаж, CTA зөвхөн сум (нэр нь sr-only) — хоёр зам
 * нэг дэлгэцэд зэрэг харагдах ёстой. Сум eyebrow-ийн мөрөнд (баруун дээд
 * буланд) суух тул гарчиг бүтэн өргөнөөр урсаж 2 мөрөнд багтана — сум
 * гарчгийн хажууд байхад урт гарчиг 3 мөр болж, `auto-rows-fr`-ээр хоёр
 * картыг хоёуланг нь өндөрсгөдөг байв.
 */
export async function IntentCards() {
  const { buildDiscountPct } = await getMenuPerks();
  return (
    <div className="grid auto-rows-fr gap-4 md:grid-cols-2">
      {cardsFor(buildDiscountPct).map((card) => (
        <IntentCardView key={card.href} card={card} />
      ))}
    </div>
  );
}

function IntentCardView({ card }: { card: IntentCard }) {
  const titleId = `intent-${card.index}-title`;
  return (
    <section
      aria-labelledby={titleId}
      className="force-black bg-card group relative grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-3 overflow-hidden rounded-2xl md:grid-cols-1 md:grid-rows-[auto_1fr] md:items-stretch md:gap-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] lg:grid-rows-1"
    >
      <SideImage
        src={card.image}
        sizes="(max-width: 767px) 128px, (max-width: 1024px) 50vw, 22vw"
        className="relative min-h-24 self-stretch overflow-hidden md:aspect-video md:min-h-0 lg:order-2 lg:aspect-auto lg:min-h-80"
        imageClassName={cn(
          "object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100 lg:object-center",
          card.imagePosition,
        )}
        fallbackClassName="bg-muted"
      />

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-5 pr-4 md:flex md:flex-col md:items-stretch md:gap-5 md:p-6 lg:order-1 lg:gap-8">
        <p className="text-muted-foreground flex min-w-0 items-center gap-2 text-xs font-medium tracking-[0.08em] whitespace-nowrap uppercase md:gap-3 md:tracking-[0.2em]">
          <span className="text-foreground tabular-nums">{card.index}</span>
          <span
            aria-hidden
            className="bg-field-edge hidden h-px w-6 md:block"
          />
          <span className="truncate">{card.eyebrow}</span>
        </p>

        <div className="col-span-2 space-y-1.5 md:space-y-3 lg:my-auto">
          <h2
            id={titleId}
            className="text-base/snug font-semibold tracking-tight text-balance wrap-break-word md:text-3xl/tight"
          >
            {card.title.split("\n").map((line, i) => (
              <React.Fragment key={line}>
                {i > 0 && (
                  <>
                    <br className="md:hidden" />{" "}
                  </>
                )}
                {line}
              </React.Fragment>
            ))}
          </h2>
          <p className="text-muted-foreground hidden max-w-md text-pretty md:block">
            {card.body}
          </p>
          <ul className="flex flex-wrap gap-1.5 md:gap-2 md:pt-1">
            {card.meta.map((m) => (
              <li
                key={m.label}
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums md:px-3 md:py-1",
                  m.sale
                    ? "bg-sale text-sale-foreground font-semibold"
                    : "bg-secondary text-secondary-foreground",
                )}
              >
                {m.label}
              </li>
            ))}
          </ul>
        </div>

        <Link
          href={card.href}
          className="bg-primary text-primary-foreground group-hover:bg-cta group-hover:text-cta-foreground max-md:text-foreground col-start-2 row-start-1 inline-flex size-8 items-center justify-center gap-2 rounded-full text-sm font-medium transition-[gap,background-color,color] duration-300 group-hover:gap-3 after:absolute after:inset-0 after:rounded-2xl motion-reduce:transition-none max-md:-my-2 max-md:bg-transparent md:mt-auto md:h-11 md:w-fit md:justify-start md:px-5"
        >
          <span className="max-md:sr-only">{card.cta}</span>
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
    </section>
  );
}
