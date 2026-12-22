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

type Step = { title: string; body: string };

/**
 * `/gift/[token]`-ийн бодит дараалал. Холбоос аль хэдийн нээгдсэн тул тэр
 * алхам байхгүй. Оноо нь бүртгүүлмэгц биш — хуудсан дээрх товчийг дарсны
 * дараа л орно (автомат redeem байхгүй).
 */
export function recipientSteps(
  viewer: "guest" | "signed-in",
  amount: number,
): Step[] {
  const add = `${amount.toLocaleString("mn-MN")} V point-оо дансандаа нэмэх`;
  const use: Step = {
    title: "Төлбөртөө ашиглах",
    body: "Үнэртэн сонгоод төлбөр төлөхдөө «V point ашиглах»-ыг сонгоно (1 V point = 1₮).",
  };
  if (viewer === "signed-in") {
    return [
      {
        title: "V point-оо дансандаа нэмэх",
        body: `Дээрх «${add}» товчийг дарна. Товч дарсны дараа оноо дансанд тань орно.`,
      },
      use,
    ];
  }
  return [
    {
      title: "Нэвтрэх эсвэл бүртгүүлэх",
      body: "Утасны дугаараараа нэвтэрнэ, бүртгэлгүй бол бүртгүүлнэ. Дараа нь энэ хуудас руу буцна.",
    },
    {
      title: "V point-оо дансандаа нэмэх",
      body: `Энэ хуудсан дээрх «${add}» товчийг дарна. Товч дарсны дараа оноо дансанд тань орно.`,
    },
    use,
  ];
}

/**
 * Хүлээн авагчид зориулсан 3 алхам (gift-cards-plan §2.3) — `/gift-cards`,
 * имэйлд ижил үгээр (`/gift/[token]` нь `recipientSteps`).
 *
 * Timeline: дугаартай тойргуудыг шугамаар холбоно. Компьютер дээр хэвтээ
 * (3 багана, төвд), утсан дээр босоо (тойрог зүүн талд, шугам доошоо).
 * `compact`: үргэлж босоо — `/gift/[token]`-ийн нарийн баганад, тэнд
 * `steps`-ээр `recipientSteps`-ийг өгнө.
 */
export function GiftCardSteps({
  className,
  compact = false,
  steps: custom,
}: {
  className?: string;
  compact?: boolean;
  /** Өөр алхмууд (`recipientSteps`) — өгвөл `STEPS`-ийн оронд. */
  steps?: readonly Step[];
}) {
  const steps = custom ?? STEPS;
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

/**
 * `/gift/[token]`-ийн FAQ — клиентийн баталсан текст (2026-12-21). Нөхцөл
 * бүр код, тохиргоотой тулгагдсан: `settings.loyalty.redeemRate` = 1,
 * `settings.spin.spinCost` = 1000 (dev, prod), оноо зөвхөн барааны дүнд
 * (checkout `maxLoyalty`), карт төлбөр орсноос 1 жил (`mark_order_paid`).
 * Эдгээр тохиргоо өөрчлөгдвөл энд ч засна.
 */
export const GIFT_FAQ = [
  {
    q: "V point гэж юу вэ?",
    a: "V point гэдэг нь Vonscent-ийн онооны нэршил бөгөөд 1 V point нь 1₮-тэй тэнцэнэ. Та оноогоо барааны төлбөрөөсөө хасуулж ашиглах боломжтой. Мөн 1,000 V point-оор азын хүрд эргүүлж, бэлэг хожих боломжтой.",
  },
  {
    q: "Оноогоо нэг дор бүгдийг нь ашиглах ёстой юу?",
    a: "Үгүй. Та онооныхоо тодорхой хэсгийг ашиглаад, үлдсэнийг нь дараагийн захиалгадаа зарцуулж болно.",
  },
  {
    q: "Хүргэлтийн төлбөрийг оноогоор төлж болох уу?",
    a: "Үгүй. Оноогоо зөвхөн барааны дүнгээс хасах боломжтой. Хүргэлтийн төлбөрийг тусад нь төлнө.",
  },
  {
    q: "Бэлгийн картаа хэзээнээс өмнө оноо болгох ёстой вэ?",
    a: "Худалдан авсан өдрөөс хойш 1 жилийн дотор оноо болгох боломжтой.",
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
