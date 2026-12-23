"use client";

import * as React from "react";
import Link from "next/link";
import { useRoutePathname } from "@/lib/route-pathname";
import {
  ArrowRight,
  Box,
  ChevronRight,
  CreditCard,
  FlaskRound,
  Gift,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquarePlus,
  Package,
  PackageSearch,
  Ticket,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  STORE_NAV_PRIMARY,
  STORE_NAV_SECONDARY,
  isNavActive,
  visibleNavItems,
  type StoreNavItem,
} from "./store-nav";
import { NavNewBadge } from "./nav-new-badge";
import { buildHint, reviewHint, type MenuPerks } from "./menu-perks";
import { ThemeSwitcher } from "./theme-switcher";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import { useIsStaff } from "@/features/account/use-staff";
import { useProfileSummary } from "@/features/account/use-profile-summary";
import { useSignOutConfirm } from "@/features/account/components/use-sign-out-confirm";
import { cn } from "@/lib/utils";
import { useNewBadge } from "@/features/account/use-new-badge";
import { COUPONS_NEW_BADGE_UNTIL } from "@/lib/constants";
import { useFeatureFlag, useFeatureFlagSet } from "@/components/feature-flags";
import { MenuAvatar } from "@/features/account/components/profile-menu";

/**
 * Гол зорилгууд — том, бичвэрээр. Цэсэнд зориулсан нэр + тайлбартай
 * (header-ийн `STORE_NAV_*`-аас урт): юу хийж, юу хожихыг шууд хэлнэ.
 * «Каталог» нь доод цэс (`BottomNav`)-д, «Үнэрээ олох» (quiz) нүүрний
 * IntentCards-д бий. Тугтай мөр (`flag`) тэр туг нээлттэй үед л.
 */
function menuFeatured(perks: MenuPerks | null): StoreNavItem[] {
  return [
    {
      href: "/collections",
      label: "Бэлэн багц үнэртнүүд",
      hint: "Таны цагийг хэмнэнэ. Орчин нөхцөлд тааруулан бэлтгэсэн багцууд",
    },
    {
      href: "/collections/build",
      label: "Өөрийн багцыг бүтээх",
      hint: buildHint(perks),
    },
    {
      href: "/account/orders",
      label: "Сэтгэгдэл бичих",
      hint: reviewHint(perks),
    },
    {
      href: "/lucky-wheel",
      label: "Азын хүрд",
      hint: "Өдөр бүр үнэгүй эргүүлж купон, оноо, багц үнэртэн хожоорой",
      flag: "lucky_wheel",
    },
    {
      href: "/account/tier",
      label: "Түвшин",
      hint: "Захиалга хийх бүртээ түвшин ахиж, илүү олон давуу талыг эдлээрэй",
      flag: "user_tiers",
    },
  ];
}

/**
 * Үнэртний шил, хэрэгсэл, бэлгийн карт — туг нээлттэй үед гол жагсаалтын
 * ДООР жижиг мөрөөр (тайлбаргүй). Том мөр болговол цэс 8 мөр болж, тусламжийн
 * холбоос, загвар солих товч хоёр дахь дэлгэц рүү түлхэгддэг байв.
 */
const MENU_HIDDEN = new Set([
  "/catalog",
  "/collections",
  "/collections/build",
  "/quiz",
  // `menuFeatured`-д тайлбартайгаар аль хэдийн бий.
  "/lucky-wheel",
]);
const MENU_EXTRA = [...STORE_NAV_PRIMARY, ...STORE_NAV_SECONDARY].filter(
  (item) => !MENU_HIDDEN.has(item.href),
);
const EXTRA_ICONS: Record<string, LucideIcon> = {
  "/bottles": FlaskRound,
  "/extras": Box,
  "/gift-cards": CreditCard,
};

/**
 * Уншиж танилцах хуудсууд — жижгээр. «Захиалга хайх» энд БИШ: зочинд
 * таних картын дотор (дээд хэсэгт, ил), нэвтэрсэн хүнд «Захиалга» товчлол бий.
 * Доод бүдэг жагсаалтад байхад зочин олдоггүй байв.
 */
const SECONDARY = [
  { href: "/contact", label: "Холбоо барих", icon: Mail },
  { href: "/faq", label: "Түгээмэл асуулт", icon: HelpCircle },
] as const;

/** `SECONDARY`-ийн сүүлд — feature flag `perfume_requests` (0137). */
const REQUEST_LINK = {
  href: "/request",
  label: "Үнэртэн санал болгох",
  icon: MessageSquarePlus,
} as const;

/**
 * Цэс доторх «Шинэ» — купоны тэмдэгтэй ижил ногоон. Улаан (`destructive`,
 * header-ийн өгөгдмөл) нь энд алдаа/устгах мэт уншигдана.
 */
const MENU_BADGE = "bg-success/10 text-success";

/** Нэвтэрсэн хэрэглэгчийн богино замууд — таних хэсгийн доор. */
const ACCOUNT_SHORTCUTS = [
  { href: "/account/orders", label: "Захиалга", icon: Package },
  { href: "/account/loyalty", label: "V point", icon: Gift },
  { href: "/account/coupons", label: "Купон", icon: Ticket, badge: "coupons" },
] as const;

export function MobileMenu({
  className,
  social,
  perks = null,
}: {
  className?: string;
  /** Тайлбарт орох тохиргооны тоонууд (server) — null бол тоогүй тайлбар. */
  perks?: MenuPerks | null;
  /** Сошиал холбоосууд — server slot (social-links.tsx), өөрийн гарчигтай хэсэг. */
  social?: React.ReactNode;
}) {
  const pathname = useRoutePathname();
  const [askSignOut, signOutDialog] = useSignOutConfirm();
  const isStaff = useIsStaff();
  const { profile, loading, configured } = useProfileSummary();
  const couponsNew = useNewBadge("coupons", COUPONS_NEW_BADGE_UNTIL);
  const flags = useFeatureFlagSet();
  const primary = visibleNavItems(menuFeatured(perks), flags);
  const extra = visibleNavItems(MENU_EXTRA, flags);
  const secondary = [
    ...SECONDARY,
    ...(useFeatureFlag("perfume_requests") ? [REQUEST_LINK] : []),
  ];

  const isActive = (href: string) => isNavActive(href, pathname);

  return (
    <>
      {signOutDialog}
      <Sheet>
        <SheetTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            // `Button` svg-г 16px болгодог — хайлт, хонх, сагстай ижил 20px.
            className={cn("[&_svg]:size-5", className)}
            aria-label="Цэс"
          >
            <Menu className="size-5" />
          </Button>
        </SheetTrigger>

        <SheetContent
          side="left"
          // Theme солих дугуй шилжилтийн зуур бүтэн өнгөтэй (theme-switcher.tsx).
          data-vt-solid=""
          // Radix эхний товч (theme switch)-ийг focus хийдэг — iOS Safari
          // түүнийг :focus-visible гэж ring зурдаг байв. Самбар өөрөө focus
          // авна; Tab-аар товчнууд руу хэвээр шилжинэ.
          // «Гарах»-ын баталгаажуулах цонх Sheet-ийн ГАДНА зурагддаг. Touch
          // дээр Radix «гадна дарсан»-ыг `click` дээр шалгадаг тул «Болих»-ыг
          // товшиход цонх аль хэдийн хаагдсан байж, самбар хамт хаагддаг байв.
          // Тэр цонх доторх (эсвэл DOM-оос салсан) товшилтыг тооцохгүй.
          onInteractOutside={(e) => {
            const target = e.detail.originalEvent.target;
            if (
              target instanceof Element &&
              (!target.isConnected || target.closest('[role="alertdialog"]'))
            )
              e.preventDefault();
          }}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          // Sheet-ийн absolute ✕ (ui/sheet.tsx-ийн сүүлчийн хүүхэд) картын
          // агуулгатай тэгшлэгддэггүй — нууж, картын мөрөнд өөрийн `MenuClose`.
          className="bg-popover/95 shadow-lift flex w-[86vw] max-w-sm flex-col gap-0 p-0 backdrop-blur-xl outline-none [&>button:last-child]:hidden"
        >
          {/* Толгой: лого БАЙХГҮЙ (дэлгүүрийн header-т аль хэдийн бий) —
            зөвхөн Sheet-ийн өөрийн хаах товч баруун дээд буланд. «Цэс» гэдэг
            үг дэлгэц уншигчид л үлдэнэ. */}
          <SheetTitle className="sr-only">Цэс</SheetTitle>

          {/* 1. Таних хэсэг — гүйлгэхгүй толгой. ✕ нь картын баруун дээд
            буланд (absolute): тусдаа хоосон мөр байхгүй, жагсаалт ДООР нь
            гүйлгэгдэх тул ✕-ийн доогуур юу ч орохгүй. */}
          <div className="animate-fade-up animation-duration-[380ms] shrink-0 px-5 pt-3 pb-2 motion-reduce:animate-none">
            {loading ? (
              <div className="relative">
                <div className="bg-secondary h-19 animate-pulse rounded-2xl" />
                <MenuClose />
              </div>
            ) : profile ? (
              <div className="bg-secondary relative rounded-2xl p-1.5">
                <MenuClose />
                <SheetClose asChild>
                  <Link
                    href="/account"
                    // `mr-10` — баруун дээд булангийн ✕-д зай.
                    className="hover:bg-accent mr-10 flex min-w-0 items-center gap-3 rounded-[0.875rem] p-2.5 transition-colors"
                  >
                    <Avatar profile={profile} />
                    <span className="min-w-0">
                      <span className="block truncate text-base font-semibold tracking-tight">
                        {profile.name}
                      </span>
                      {profile.handle && (
                        <span className="text-muted-foreground block truncate text-xs">
                          {profile.handle}
                        </span>
                      )}
                    </span>
                  </Link>
                </SheetClose>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {ACCOUNT_SHORTCUTS.map((item) => (
                    <SheetClose asChild key={item.href}>
                      <Link
                        href={item.href}
                        // Хагас тунгалаг — гол жагсаалтаас тод харагдаж өрсөлдөхгүй.
                        className="bg-background/50 hover:bg-accent relative flex h-14 flex-col items-center justify-center gap-1 rounded-[0.875rem] transition-colors"
                      >
                        {"badge" in item && couponsNew && (
                          <span className="bg-success/10 text-success absolute top-1.5 right-1.5 rounded-full px-1.5 text-[10px]/4 font-medium">
                            Шинэ
                          </span>
                        )}
                        <item.icon className="text-muted-foreground size-4" />
                        <span className="text-sm font-medium">
                          {item.label}
                        </span>
                      </Link>
                    </SheetClose>
                  ))}
                </div>
              </div>
            ) : (
              <div className="bg-secondary relative rounded-2xl p-3.5">
                <MenuClose />
                <p className="pr-9 text-base font-semibold tracking-tight">
                  Тавтай морил
                </p>
                <p className="text-muted-foreground mt-1 text-sm/snug">
                  Бүртгэлээ үүсгээд захиалга хийснээр оноо цуглуулах, купон
                  ашиглах боломжтой.
                </p>
                {configured && (
                  // Шинэ хүнд бүртгүүлэх нь гол үйлдэл — зүүн талд, дүүргэлттэй.
                  <div className="mt-3 flex gap-2">
                    <SheetClose asChild>
                      <Button
                        asChild
                        size="sm"
                        // `bg-primary` нь харанхуй горимд (#262626) картаас
                        // ялгарахгүй — CTA token хоёр горимд тод.
                        className="bg-cta text-cta-foreground hover:bg-cta/90 flex-1"
                      >
                        <Link href="/register">Бүртгүүлэх</Link>
                      </Button>
                    </SheetClose>
                    <SheetClose asChild>
                      <Button
                        asChild
                        size="sm"
                        variant="ghost"
                        className="hover:bg-accent flex-1"
                      >
                        <Link href="/login">Нэвтрэх</Link>
                      </Button>
                    </SheetClose>
                  </div>
                )}
                {/* Бүртгэлгүй захиалсан зочны зам — ил газар (доод бүдэг
                    жагсаалтад олддоггүй байв). */}
                <SheetClose asChild>
                  <Link
                    href="/order/find"
                    // Нэг мөр (text-xs), хуваагчгүй — картын өндрийг ~30px багасгана.
                    className="hover:text-foreground text-muted-foreground mt-1.5 -mb-1.5 flex min-h-11 items-center gap-2 text-xs transition-colors"
                  >
                    <PackageSearch className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1">
                      Зочноор захиалсан уу?{" "}
                      <span className="text-foreground font-medium whitespace-nowrap">
                        Захиалгаа хайх
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0" />
                  </Link>
                </SheetClose>
              </div>
            )}
          </div>

          {/* Гүйлгэх багана; доод хэсэг (`mt-auto`) урсгал дотроо — тогтмол
            (fixed) тавцан биш. */}
          <div className="pb-safe flex flex-1 flex-col overflow-y-auto overscroll-contain px-5">
            {/* 2. Гол зорилгууд — мөр бүр гарчиг + тайлбар + сум; хуваагч
              зураасаар жагсаалт гэдэг нь танигдана */}
            <nav className="divide-border mt-2 flex flex-col divide-y">
              {primary.map((item, i) => {
                const active = isActive(item.href);
                return (
                  <SheetClose asChild key={item.label}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      style={{ animationDelay: `${60 + i * 45}ms` }}
                      className={cn(
                        "animate-fade-up animation-duration-[380ms] motion-reduce:animate-none",
                        "group flex items-center gap-3 py-2.5",
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
                          {item.label}
                          {item.newBadge && (
                            <NavNewBadge item={item} className={MENU_BADGE} />
                          )}
                          {active && (
                            <span className="bg-foreground size-1.5 shrink-0 rounded-full" />
                          )}
                        </span>
                        <span className="text-muted-foreground mt-0.5 line-clamp-2 text-[13px]/snug text-pretty">
                          {item.hint}
                        </span>
                      </span>
                      {/* Нимгэн chevron — 5 дугуй сум давтагдаж шуугиан үүсгэдэг байв;
                        идэвхтэй мөрийг гарчгийн цэг тэмдэглэнэ. */}
                      <ChevronRight
                        aria-hidden
                        className={cn(
                          "size-5 shrink-0 transition-transform group-hover:translate-x-0.5",
                          active ? "text-foreground" : "text-muted-foreground",
                        )}
                      />
                    </Link>
                  </SheetClose>
                );
              })}
            </nav>

            {/* 3. Нэмэлт дэлгүүр — жижиг мөр, тодоор (тусламжаас ялгана) */}
            {extra.length > 0 && (
              <nav
                aria-label="Нэмэлт бараа"
                style={{ animationDelay: "220ms" }}
                className="animate-fade-up animation-duration-[380ms] border-border mt-1 flex flex-col border-t pt-2 motion-reduce:animate-none"
              >
                {extra.map((item) => {
                  const Icon = EXTRA_ICONS[item.href] ?? Package;
                  const active = isActive(item.href);
                  return (
                    <SheetClose asChild key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className="hover:text-foreground flex h-11 items-center gap-3 text-sm font-medium"
                      >
                        <Icon className="text-muted-foreground size-4 shrink-0" />
                        {item.label}
                        {item.newBadge && (
                          // Том гарчигт self-start; жижиг мөрөнд голдоо.
                          <NavNewBadge
                            item={item}
                            className={cn(MENU_BADGE, "self-center")}
                          />
                        )}
                        {active && (
                          <span className="bg-foreground size-1.5 shrink-0 rounded-full" />
                        )}
                      </Link>
                    </SheetClose>
                  );
                })}
              </nav>
            )}

            {/* 4. Танилцах хуудсууд — жижиг мөрүүд, бүдгээр */}
            <nav
              aria-label="Тусламж"
              style={{ animationDelay: "240ms" }}
              className="animate-fade-up animation-duration-[380ms] border-border mt-2 flex flex-col border-t pt-2 motion-reduce:animate-none"
            >
              {secondary.map((item) => (
                <SheetClose asChild key={item.href}>
                  <Link
                    href={item.href}
                    className="text-muted-foreground hover:text-foreground flex h-11 items-center gap-3 text-sm font-medium transition-colors"
                  >
                    <item.icon className="size-4 shrink-0" />
                    {item.label}
                  </Link>
                </SheetClose>
              ))}
              {configured && profile && (
                // Жагсаалтын урсгалд — доод тавцанд байхад эхний дэлгэцээс
                // хол, олдохгүй байв. Баталгаажуулах цонх Sheet-ийн ГАДНА.
                <button
                  type="button"
                  onClick={askSignOut}
                  className="text-destructive hover:text-destructive/80 flex h-11 items-center gap-3 text-sm font-medium transition-colors"
                >
                  <LogOut className="size-4 shrink-0" />
                  Гарах
                </button>
              )}
            </nav>

            {/* 5. Доод хэсэг: сошиал + загвар нэг мөрөнд, дараа нь админ (ажилтанд) */}
            <div className="border-border mt-auto border-t pt-3 pb-4">
              <div className="flex h-11 items-center justify-between gap-3">
                {social}
                <ThemeSwitcher className="ml-auto" />
              </div>

              {isStaff && (
                <SheetClose asChild>
                  <Link
                    href="/admin"
                    className="bg-secondary hover:bg-accent mt-3 flex h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium transition-colors"
                  >
                    <LayoutDashboard className="size-4 shrink-0" /> Админ хэсэг
                  </Link>
                </SheetClose>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

/** Картын баруун дээд буланд суух хаах товч — хүрэх талбар 44px. */
function MenuClose() {
  return (
    <SheetClose className="text-muted-foreground hover:bg-accent hover:text-foreground absolute top-1 right-1 z-10 flex size-11 shrink-0 items-center justify-center rounded-full transition-colors">
      <X className="size-5" />
      <span className="sr-only">Хаах</span>
    </SheetClose>
  );
}

function Avatar({
  profile,
}: {
  profile: { name: string; avatar: string | null };
}) {
  // Түвшний хүрээтэй (feature flag `user_tiers`) — цэс нээгдэх үед л.
  return (
    <MenuAvatar
      src={profile.avatar}
      name={profile.name}
      size={44}
      // Карт нь `bg-secondary` — үсэгтэй дугуй түүнтэй нийлж алга болдог байв.
      plainClassName="bg-background"
    />
  );
}
