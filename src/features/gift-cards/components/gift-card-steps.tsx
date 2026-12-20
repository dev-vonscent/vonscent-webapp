import { cn } from "@/lib/utils";

const STEPS = [
  {
    title: "Холбоос дээр дарна",
    body: "Имэйлээр ирсэн «Бэлгээ авах» холбоос дээр дарна. Утсаар QR уншуулж ч болно.",
  },
  {
    title: "Утасны дугаараараа бүртгүүлнэ",
    body: "Утасны дугаараа бичээд SMS-ээр баталгаажуулж бүртгэлээ үүсгэнэ.",
  },
  {
    title: "Оноо дансанд орно",
    body: "Картын дүн V point болж дансанд нь орно (1 оноо = 1₮). Үнэртэн сонгоод төлбөр төлөхдөө «V point ашиглах»-ыг сонгоно.",
  },
] as const;

/**
 * Хүлээн авагчид зориулсан 3 алхам (gift-cards-plan §2.3) — `/gift-cards`,
 * `/gift/[token]`, имэйлд ижил үгээр.
 *
 * Timeline: дугаартай тойргуудыг шугамаар холбоно. Компьютер дээр хэвтээ
 * (3 багана, төвд), утсан дээр босоо (тойрог зүүн талд, шугам доошоо).
 * `compact`: үргэлж босоо — `/gift/[token]`-ийн нарийн баганад. Тэнд хүлээн
 * авагч холбоос дээр аль хэдийн дарсан тул `skipOpened`-оор эхний алхмыг
 * алгасна.
 */
export function GiftCardSteps({
  className,
  compact = false,
  skipOpened = false,
}: {
  className?: string;
  compact?: boolean;
  skipOpened?: boolean;
}) {
  const steps = skipOpened ? STEPS.slice(1) : STEPS;
  const row = !compact;
  return (
    <ol className={cn(row && "sm:grid sm:grid-cols-3", className)}>
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        return (
          <li
            key={s.title}
            className={cn(
              "relative flex gap-4 pb-8 last:pb-0",
              row &&
                "sm:flex-col sm:items-center sm:gap-0 sm:px-4 sm:pb-0 sm:text-center",
            )}
          >
            {/* Холбох шугам: утсан дээр тойргийн доороос дараагийнх руу,
                компьютер дээр тойргийн төвөөс дараагийн баганын төв рүү. */}
            {!last && (
              <span
                aria-hidden="true"
                className={cn(
                  "bg-secondary absolute top-14 bottom-0 left-7 w-1 -translate-x-1/2",
                  row &&
                    "sm:top-7 sm:bottom-auto sm:left-1/2 sm:h-1.5 sm:w-full sm:translate-x-0 sm:-translate-y-1/2",
                )}
              />
            )}
            <span className="bg-secondary ring-background relative z-10 flex size-14 shrink-0 items-center justify-center rounded-full text-base font-semibold tracking-wider tabular-nums ring-4">
              {String(i + 1).padStart(2, "0")}
            </span>
            <div className={cn("min-w-0 pt-3", row && "sm:pt-5")}>
              <p className="font-semibold">{s.title}</p>
              <p className="text-muted-foreground mt-1 text-sm">{s.body}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Сайтыг анх үзэж буй хүний хамгийн түгээмэл асуултууд. */
export const GIFT_FAQ = [
  {
    q: "V point гэж юу вэ?",
    a: "Vonscent-ийн оноо. 1 оноо = 1₮. Төлбөр төлөхдөө оноогоо ашиглан барааны дүнгээс хасуулна.",
  },
  {
    q: "Нэг дор бүгдийг нь зарцуулах ёстой юу?",
    a: "Үгүй. Үлдсэн оноо дансанд тань хадгалагдаж, дараагийн захиалгад ашиглагдана. Оноо болсны дараа хугацаа дуусахгүй.",
  },
  {
    q: "Хүргэлтийн төлбөрийг оноогоор төлж болох уу?",
    a: "Оноо зөвхөн барааны дүнд ашиглагдана. Хүргэлтийн төлбөрийг QPay-ээр төлнө.",
  },
  {
    q: "Кодыг хэзээ хүртэл ашиглах вэ?",
    a: "Картыг худалдаж авснаас хойш 1 жилийн дотор оноо болгох боломжтой. Хугацаа нь картын хуудсан дээр бичээстэй.",
  },
] as const;

export function GiftCardFaq({ className }: { className?: string }) {
  return (
    <dl className={cn("divide-border divide-y", className)}>
      {GIFT_FAQ.map((f) => (
        <div key={f.q} className="py-4">
          <dt className="font-medium">{f.q}</dt>
          <dd className="text-muted-foreground mt-1 text-sm">{f.a}</dd>
        </div>
      ))}
    </dl>
  );
}
