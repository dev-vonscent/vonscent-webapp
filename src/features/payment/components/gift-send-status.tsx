import Link from "next/link";
import { ArrowRight, Mail, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formatScheduled,
  type GiftSendStatus,
} from "@/features/gift-cards/send-status";
import type { PaymentView } from "../types";

/**
 * Бэлгийн картын амжилтын хуудасны илгээлтийн хэсэг: далдалсан хаяг, имэйлийн
 * төлөв, «Картаа харах» нэг дор. Төлвийг зөвхөн сангаас найдвартай ялгасан
 * үед (`send-status.ts`) тодорхой хэлнэ — ялгах боломжгүй бол саармаг.
 * «Илгээсэн» = манай имэйл үйлчилгээ хүлээж авсан; «Хүрсэн» гэж хэлэхгүй.
 */
export function GiftSendStatusCard({
  giftCard,
}: {
  giftCard: NonNullable<PaymentView["giftCard"]>;
}) {
  const status: GiftSendStatus = giftCard.sendStatus ?? { kind: "unknown" };
  const email = giftCard.recipientEmailMasked ?? null;
  const copy = statusCopy(status, email);

  return (
    <section
      aria-label="Бэлгийн картын илгээлт"
      className="bg-card mt-3 rounded-2xl p-4 md:p-5"
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "bg-secondary flex size-10 shrink-0 items-center justify-center rounded-full",
            copy.tone === "warn" ? "text-warning" : "text-foreground",
          )}
        >
          <copy.icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium" role="status">
            {copy.title}
          </p>
          {copy.email && (
            <p className="text-muted-foreground mt-0.5 truncate text-sm">
              {copy.email}
            </p>
          )}
          {copy.note && (
            <p className="text-muted-foreground mt-2 flex items-start gap-2 text-xs">
              <span
                aria-hidden="true"
                className={cn(
                  "mt-1 size-1.5 shrink-0 rounded-full",
                  copy.tone === "warn" ? "bg-warning" : "bg-done",
                )}
              />
              {copy.note}
            </p>
          )}
          {/* Сайт border хэрэглэдэггүй — hairline нь `gold-rule`. */}
          <div className="gold-rule mt-3" />
          <div className="pt-1">
            <Link
              href="/account/gift-cards"
              className="hover:text-foreground/80 inline-flex min-h-10 items-center gap-2 text-sm font-medium"
            >
              Картаа харах
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

interface Copy {
  icon: typeof Mail;
  title: string;
  email: string | null;
  note: string | null;
  tone: "ok" | "warn";
}

function statusCopy(status: GiftSendStatus, email: string | null): Copy {
  const base = { icon: Mail, email, tone: "ok" as const };
  switch (status.kind) {
    case "sending":
      return {
        ...base,
        title: "Имэйл илгээж байна",
        note: "Энэ хуудсыг хааж болно. Төлвийг «Картаа харах»-аас шалгана.",
      };
    case "sent":
      return {
        ...base,
        title: email ? `${email} руу илгээсэн` : "Имэйл илгээсэн",
        email: null,
        note: null,
      };
    case "scheduled":
      return {
        ...base,
        title: `${formatScheduled(status.at)}-д илгээнэ`,
        note: null,
      };
    case "retrying":
      return {
        ...base,
        tone: "warn",
        title: "Имэйл илгээхэд түр саатлаа",
        note: "Та одоохондоо юу ч хийх шаардлагагүй.",
      };
    case "failed":
      return {
        ...base,
        icon: TriangleAlert,
        tone: "warn",
        title: "Имэйл илгээж чадсангүй",
        note: "«Картаа харах» хэсгээс хаягаа шалгаад дахин илгээнэ үү.",
      };
    case "unknown":
      return {
        ...base,
        title: "Илгээлтийн төлвийг «Картаа харах»-аас шалгана уу",
        note: null,
      };
  }
}
