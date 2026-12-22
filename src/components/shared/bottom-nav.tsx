"use client";

import * as React from "react";
import Link from "next/link";
import { useRoutePathname } from "@/lib/route-pathname";
import {
  Home,
  LayoutGrid,
  Heart,
  User,
  Boxes,
  Loader2,
  MessageCircle,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { DARK_STAGE_ROUTES } from "@/lib/constants";
import { selectWishCount, useWishlist } from "@/features/wishlist/store";
import {
  useBottomBarClaimed,
  useScrollHidden,
} from "@/components/shared/bottom-nav-store";
import { useChatLauncher } from "@/features/chat/use-chat-launcher";

/**
 * Шил гадаргуу — цэс ба чатын товч хоёуланд. Тунгалаг дэвсгэр + хүчтэй
 * blur/saturate нь ард гүйж буй зургийн өнгийг шингээнэ; нимгэн хүрээ ба
 * дээд ирмэгийн гэрэл (inset) нь шилний ирмэгийг заана. Gradient-гүй.
 */
const GLASS =
  "bg-secondary/55 border-foreground/10 inset-shadow-foreground/10 shadow-lift border inset-shadow-2xs backdrop-blur-xl backdrop-saturate-150";

const LEFT = [
  { href: "/", label: "Нүүр", icon: Home },
  { href: "/catalog", label: "Каталог", icon: LayoutGrid },
  { href: "/collections", label: "Багц", icon: Boxes },
] as const;

const RIGHT = [
  { href: "/wishlist", label: "Хүсэл", icon: Heart },
  // No prefetch: for a guest, middleware answers /account with a redirect to
  // /login, and the router caches that redirect. After signing in, a tap here
  // (or the post-login navigation) replayed it and showed the login form
  // again — vercel/next.js#88937. The page is behind auth either way, so
  // there is nothing useful to warm.
  { href: "/account", label: "Профайл", icon: User, prefetch: false },
] as const;

export function BottomNav() {
  const pathname = useRoutePathname();
  const wishCount = useWishlist(selectWishCount);
  // Хуудасны үйлдлийн зурвас доод ирмэгийг эзэлсэн үед цэс замаа тавьж өгнө
  // (`useClaimBottomBar`). Унтраахын оронд гулсаж буух нь хаашаа явсныг
  // харуулж, буцаж гарахдаа ч гэнэт үсэрдэггүй.
  // Доош гүйлгэхэд header-тэй хамт гулсаж бууж, дээш гүйлгэхэд гарна.
  const claimed = useBottomBarClaimed();
  const scrollHidden = useScrollHidden();
  const hidden = claimed || scrollHidden;
  // Зурвас хаагдаж буцаж гарахдаа л 150ms хүлээнэ (зурвас гулсаж гарахыг).
  // Гүйлгэлтээр гарахдаа header-тэй зэрэг, хоцрохгүй.
  const [afterClaim, setAfterClaim] = React.useState(false);
  if (claimed && !afterClaim) setAfterClaim(true);
  if (scrollHidden && !claimed && afterClaim) setAfterClaim(false);

  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);
  const badgeFor = (href: string) =>
    mounted && href === "/wishlist" ? wishCount : 0;

  // Цэс ба чатын товч нь ТУСДАА fixed элемент, аль нь ч дэлгэцийн хоёр
  // ирмэгийг хүртэл сунадаггүй. iOS 26 WebKit доод ирмэгийн ойрх, бүтэн
  // өргөнтэй fixed элементийг (тунгалаг, pointer-events-none ч гэсэн) «доод
  // toolbar» гэж үзээд доор нь хуудсыг зурахаа больж цул өнгөөр дүүргэдэг —
  // сайтын доод хэсэг тасарсан мэт харагддаг байв (Safari, Arc). Нуугдахдаа
  // `invisible` болж, ирмэгийн доор translate-тэй хэвээр тоологдохгүй.
  const bar = cn(
    "bottom-float pointer-events-none fixed z-40 transition-[translate,visibility] duration-300 ease-out motion-reduce:transition-none md:hidden",
    // Over a black stage (the wheel) the bar is black in every theme.
    DARK_STAGE_ROUTES.includes(pathname) && "force-black",
    // Буцаж гарахдаа «Захиалах» зурвас гулсаж гарахыг хүлээнэ.
    hidden ? "invisible translate-y-[140%]" : afterClaim && "delay-150",
  );

  return (
    <>
      {/* Дээд pill шиг зүүн талд 16px, баруун талд нь чатын товч (62) + зай (8)
          + 16px. Чатын дугуй цэстэй ижил өндөр: таб 48 + padding 12 + хүрээ 2 = 62px.
          `aspect-square` + stretch нь өргөнийг хожуу тогтоож төвлөрөлтийг
          эвддэг (360px дээр дэлгэцээс гардаг байсан) тул тогтмол хэмжээ. */}
      <div className={cn(bar, "right-21.5 left-4")}>
        <nav
          aria-label="Үндсэн цэс"
          // Дэлгэцээс гарсан цэс гарын товчлуураар ч бариулахгүй байх ёстой.
          inert={hidden}
          className={cn(
            GLASS,
            "pointer-events-auto flex w-full items-center justify-between rounded-full p-1.5",
          )}
        >
          {LEFT.map((item) => (
            <Tab
              key={item.href}
              {...item}
              active={isActive(item.href)}
              current={pathname === item.href}
              badge={badgeFor(item.href)}
            />
          ))}

          {RIGHT.map((item) => (
            <Tab
              key={item.href}
              {...item}
              active={isActive(item.href)}
              current={pathname === item.href}
              badge={badgeFor(item.href)}
            />
          ))}
        </nav>
      </div>
      <div className={cn(bar, "right-4")}>
        <ChatTab hidden={hidden} />
      </div>
    </>
  );
}

/**
 * Утасны чатын орох хаалга. Хөвөгч товч бараа, сагслах товчийг дардаг
 * байсан тул цэсний хажууд, цэстэй ижил өндөр дугуй товч болгосон.
 */
function ChatTab({ hidden }: { hidden: boolean }) {
  const { connecting, unread, launch, intentProps } = useChatLauncher();
  return (
    <button
      type="button"
      onClick={() => void launch()}
      {...intentProps}
      inert={hidden}
      data-chat-entry
      aria-busy={connecting}
      aria-label={
        unread > 0 ? `Админаас ${unread} шинэ мессеж` : "Бидэнтэй чатлах"
      }
      className={cn(
        GLASS,
        "text-foreground pointer-events-auto relative flex size-15.5 shrink-0 flex-col items-center justify-center gap-1 rounded-full",
      )}
    >
      {/* Цэсний табуудтай ижил: icon + шошго (360px-ээс доош зөвхөн icon). */}
      {connecting ? (
        <Loader2 className="size-5 animate-spin" />
      ) : (
        <MessageCircle className="size-5" strokeWidth={1.8} />
      )}
      <span
        aria-hidden
        className="text-[10px] leading-none font-medium max-[359px]:hidden"
      >
        Чат
      </span>
      {unread > 0 && (
        <span className="bg-destructive text-destructive-foreground absolute top-1.5 right-2 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-semibold tabular-nums">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </button>
  );
}

function Tab({
  href,
  label,
  icon: Icon,
  prefetch,
  active,
  current,
  badge,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  /** `false` for auth-gated pages — see `RIGHT`. */
  prefetch?: false;
  active: boolean;
  /** Яг энэ хуудсан дээр байгаа эсэх (дэд хуудас биш). */
  current: boolean;
  badge: number;
}) {
  // Аль хэдийн нээлттэй байгаа таб дээр дахин дарахад дахин ачаалахын оронд
  // дээш гүйлгэнэ (iOS-ийн таб цэсний зуршил). Query (каталогийн шүүлтүүр)
  // хадгалагдана — Link рүү явбал `/catalog` болж шүүлтүүр арилах байсан.
  const onClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!current || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <Link
      href={href}
      prefetch={prefetch}
      onClick={onClick}
      // Жижиг дэлгэцэнд шошго нуугдах тул нэр энд.
      aria-label={label}
      aria-current={active ? "page" : undefined}
      // Icon дангаараа «Каталог» (сүлжээ) ба «Багц» (хайрцаг)-ийг ялгахад
      // хэцүү — шошго нь таамаглалыг арилгана. Идэвхтэйг тод жингээр заана.
      className={cn(
        "relative flex h-12 min-w-11 flex-1 flex-col items-center justify-center gap-1 rounded-full transition-colors max-[359px]:min-w-10",
        active
          ? "text-foreground"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon className="size-5" strokeWidth={active ? 2.3 : 1.8} />
      {/* 360px-ээс жижиг дэлгэцэнд шошго багтахгүй — зөвхөн icon. */}
      <span
        aria-hidden
        className={cn(
          "text-[10px] leading-none max-[359px]:hidden",
          active ? "font-semibold" : "font-medium",
        )}
      >
        {label}
      </span>
      {/* Шошгогүй (жижиг дэлгэц) үед идэвхтэйг цэгээр заана. */}
      {active && (
        <span className="bg-foreground absolute bottom-1 hidden size-1 rounded-full max-[359px]:block" />
      )}
      {badge > 0 && (
        <span className="bg-foreground text-background absolute top-0 right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-semibold">
          {badge}
        </span>
      )}
    </Link>
  );
}
