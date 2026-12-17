import Link from "next/link";
import { ChevronRight, Library, PencilLine } from "lucide-react";
import type { LucideIcon } from "lucide-react";

const BASE = "/admin/extras/new?cat=bottled&mode=local_quantity";

const OPTIONS: {
  source: "catalog" | "custom";
  icon: LucideIcon;
  title: string;
  body: string;
}[] = [
  {
    source: "catalog",
    icon: Library,
    title: "Каталогт байгаа үнэртэн",
    body: "Грамаар зардаг үнэртэн. Нот, мэдээлэл нь каталогоос автоматаар гарна.",
  },
  {
    source: "custom",
    icon: PencilLine,
    title: "Каталогт байхгүй үнэртэн",
    body: "Грамаар зардаггүй. Брэнд, мэдээлэл, нотыг өөрөө оруулна.",
  },
];

/**
 * «Бүтэн үнэртэн нэмэх»-ийн эхний алхам (0230): каталогийн үнэртэн эсэх.
 * Хоёр урсгалын маягт өөр — каталогийнх үнэртэн сонгоход л, нөгөө нь
 * брэнд, мэдээлэл, нотыг бичнэ.
 */
export function SealedSourcePicker() {
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {OPTIONS.map(({ source, icon: Icon, title, body }) => (
        <li key={source}>
          <Link
            href={`${BASE}&source=${source}`}
            className="bg-card border-border hover:border-foreground/40 flex h-full items-start gap-4 rounded-2xl border p-4 text-left sm:p-5"
          >
            <Icon className="text-muted-foreground mt-0.5 size-6 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 space-y-1">
              <span className="block font-medium">{title}</span>
              <span className="text-muted-foreground block text-sm">
                {body}
              </span>
            </span>
            <ChevronRight
              className="text-muted-foreground mt-0.5 size-5 shrink-0"
              aria-hidden
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
