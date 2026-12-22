"use client";

import type * as React from "react";
import { forgetAccountWishlist } from "@/features/wishlist/store";

/** Гарах хүсэлт хүлээж авдаг цорын ганц цэг. */
export const SIGN_OUT_ACTION = "/api/auth/sign-out";

/**
 * Гарах товчийг тойрсон форм.
 *
 * Яагаад форм гэж: гарах нь өмнө нь `onClick` дотор
 * `await supabase.auth.signOut()` байсан бөгөөд тэр дуудлага саатвал товч
 * хариугүй хөшиж, хэрэглэгч гарсан эсэхээ ойлгохгүй үлддэг байв. Форм илгээх
 * нь браузарын өөрийнх нь шилжилт — JS гацаад зогсох орон зайгүй, хариу нь
 * 303 redirect тул үргэлж нүүр рүү буудаг (`/api/auth/sign-out`).
 *
 * Хоёр хэрэглээ:
 *   - `children`-тэй: товч нь формын дотор (жирийн байрлал).
 *   - `children`-гүй + `ref`: форм нь нуугдмал, товч нь өөр газраас
 *     `ref.current?.requestSubmit()`-ээр илгээнэ. Цэс/хажуугийн самбар (Radix
 *     portal) дотор товч байхад хэрэгтэй: товшилтод цэс хаагдаж, товч нь DOM-
 *     оос алга болдог тул формын өөрийнх нь байршил цэсний ГАДНА байх ёстой.
 *     `requestSubmit()` нь шууд ажилладаг тул хаагдах дараалалд хамаарахгүй.
 */
export function SignOutForm({
  ref,
  className,
  children,
  next,
}: {
  ref?: React.Ref<HTMLFormElement>;
  className?: string;
  children?: React.ReactNode;
  /** Гарсны дараа очих зам (өгөгдмөл: нүүр). */
  next?: string;
}) {
  return (
    <form
      ref={ref}
      method="post"
      action={SIGN_OUT_ACTION}
      className={className}
      hidden={!children}
      // Бүртгэлийн хүслийн жагсаалт (localStorage) хуудас солигдохоос өмнө
      // арилна — гарсны дараах нүүр хуудсанд, дараагийн бүртгэлд түр ч
      // харагдахгүй. DB-ийн жагсаалт хэвээр, дахин нэвтрэхэд буцаж ирнэ.
      onSubmit={forgetAccountWishlist}
    >
      {next && <input type="hidden" name="next" value={next} />}
      {children}
    </form>
  );
}
