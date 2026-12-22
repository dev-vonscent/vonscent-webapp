"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { safeNext } from "@/lib/safe-next";

/**
 * Буцах товчны хаяг, шошго. Бэлгийн картын урсгалаас (`?next=`) ирсэн бол
 * тэр хуудас руу буцаана — эс бөгөөс эхэлсэн карт / ирсэн бэлэг алга болж
 * нүүр хуудас руу шиддэг байв. `next` нь `safeNext`-ээр цэвэрлэгдсэн дотоод
 * зам; бусад `next` (checkout г.м.) хуучнаараа дэлгүүр рүү.
 */
export function authBackTarget(
  pathname: string,
  rawNext: string | null,
): { href: string; label: string } {
  if (pathname.startsWith("/forgot-password")) {
    return { href: "/login", label: "Нэвтрэх рүү буцах" };
  }
  const next = safeNext(rawNext);
  if (next.startsWith("/gift-cards/")) {
    return { href: next, label: "Бэлгийн карт руу буцах" };
  }
  if (next.startsWith("/gift/")) {
    return { href: next, label: "Бэлэг рүү буцах" };
  }
  return { href: "/", label: "Дэлгүүр рүү буцах" };
}

const CLASS =
  "glass text-muted-foreground hover:text-foreground shadow-soft absolute top-4 left-4 z-10 flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm transition-all hover:-translate-x-0.5 sm:top-6 sm:left-6";

/**
 * Auth дэлгэцийн зүүн дээд буцах pill — маршрут, `?next=`-ээ дагана:
 * нууц код сэргээхэд нэвтрэх рүү, бэлгийн урсгалд тэр хуудас руу, бусад
 * үед дэлгүүр рүү. `useSearchParams` тул layout-д Suspense дотор.
 */
export function AuthBackPill() {
  const pathname = usePathname();
  const params = useSearchParams();
  const { href, label } = authBackTarget(pathname, params.get("next"));
  return (
    <Link href={href} className={CLASS}>
      <ArrowLeft className="size-4" />
      {label}
    </Link>
  );
}

/** Suspense fallback — search param уншихаас өмнөх энгийн хувилбар. */
export function AuthBackPillFallback() {
  return (
    <Link href="/" className={CLASS}>
      <ArrowLeft className="size-4" />
      Дэлгүүр рүү буцах
    </Link>
  );
}
