import { Suspense } from "react";
import { SiteHeader } from "@/components/shared/site-header";
import { ContactFab, MenuSocialLinks } from "@/components/shared/social-links";
import { BottomNav } from "@/components/shared/bottom-nav";
import { WelcomeGiftDialog } from "@/features/campaigns/components/welcome-gift-dialog";
import { WishlistSync } from "@/features/wishlist/sync";
import { ScrollReset } from "@/components/shared/scroll-reset";
import { SkipLink } from "@/components/shared/skip-link";
import { CatalogMenu } from "@/features/catalog/components/catalog-menu";
import {
  getLiveEventPcts,
  getLiveSaleEvents,
} from "@/features/sale-events/api";
import { eventBadgeMap, eventThemeMap } from "@/features/sale-events/lib";
import { SALE_EVENT_TICKER_DEFAULT } from "@/lib/constants";
import { SaleEventsProvider } from "@/features/sale-events/components/sale-events-provider";
import { getLiveBundleEvents } from "@/features/collections/api";
import { getMenuPerks } from "@/features/content/api";
import { SaleEventTicker } from "@/features/sale-events/components/sale-event-ticker";

/**
 * The footer arrives through a parallel route slot rather than being rendered
 * here, because it belongs to the home page alone.
 *
 * A slot rather than a `usePathname()` check: `@footer/page.tsx` matches only
 * `/`, and every other route falls to `@footer/default.tsx`, which renders
 * nothing. So the footer is not merely hidden off the home page — it is never
 * rendered. (The contact button does read `getSocialSettings()` on every
 * route, but through the request-cached settings fetch most pages already
 * make, streamed in a `Suspense` slot so it never holds the page back.)
 *
 * It also stays a *sibling* of `<main>`. Moving it into the page would have
 * nested it inside `<main>`, where `<footer>` loses its `contentinfo` landmark
 * and screen-reader users lose the jump target.
 */
export default async function ShopLayout({
  children,
  footer,
}: {
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  // Арга хэмжээ (0181): каталогийн chip, картын badge. Кэштэй (60с), туг
  // хаалттай / алдаатай үед хоосон — хуудсыг хэзээ ч унагахгүй.
  // 16.7: бэлэн багцтай арга хэмжээ («Багц» табын chip) — `catalog` tag,
  // 3600с кэш (`getLiveBundleEvents`); туг хаалттай бол хоосон.
  // Цэсний тайлбарын тоо (багцын %, сэтгэгдлийн оноо): алдаа гарвал тоогүй
  // тайлбар — хуудсыг унагахгүй, өгөгдмөл тоо «зөв» мэт кэшлэгдэхгүй.
  const [live, pcts, bundleEvents, menuPerks] = await Promise.all([
    getLiveSaleEvents(),
    getLiveEventPcts(),
    getLiveBundleEvents(),
    getMenuPerks().catch(() => null),
  ]);
  return (
    <SaleEventsProvider
      events={live.map((e) => ({
        slug: e.slug,
        name: e.name,
        tickerTheme: e.tickerTheme ?? SALE_EVENT_TICKER_DEFAULT,
        badgeLabel: e.badgeLabel,
      }))}
      badges={eventBadgeMap(live)}
      pcts={pcts}
      themes={eventThemeMap(live)}
      bundleEventSlugs={bundleEventSlugsOf(bundleEvents)}
    >
      <ScrollReset />
      {/* Хамгийн эхний фокус авах элемент байх ёстой тул толгойн ӨМНӨ. */}
      <SkipLink />
      {/* Явж буй арга хэмжээний гүйдэг зурвас — толгойн дээр, хуудастай хамт
          гүйлгэгдэнэ (толгой нь өөрөө sticky). Туг хаалттай бол `live` хоосон. */}
      <SaleEventTicker
        events={live.map((e) => ({
          slug: e.slug,
          name: e.name,
          headline: e.headline,
          endsAt: e.endsAt,
          showCountdown: e.showCountdown,
          tickerTheme: e.tickerTheme,
        }))}
      />
      <SiteHeader
        menuPerks={menuPerks}
        menuSocial={
          <Suspense fallback={null}>
            <MenuSocialLinks />
          </Suspense>
        }
        // Taxonomy нь cache-тэй (5 мин); Suspense-ийн ачаар хуудас үүнийг
        // хүлээхгүй — цэсний агуулга хуудастай зэрэг stream-ээр ирнэ.
        menus={{
          catalog: (
            <Suspense fallback={null}>
              <CatalogMenu />
            </Suspense>
          ),
        }}
      />
      {/* Утсан дээрх `pb-24` нь доод навигацад контент дарагдахгүй байх зай.
          Footer-той (нүүр) хуудсанд тэр зай footer-ийн доор очно — эс бөгөөс
          сүүлийн хэсэг ба footer-ийн хооронд 96px хоосон зай үүсдэг. Footer нь
          animation-ы wrapper дотор ирдэг тул `~*_footer` (шууд sibling биш). */}
      <main
        id="main"
        className="flex-1 pb-24 has-[~footer,~*_footer]:pb-0 md:pb-0"
      >
        {children}
      </main>
      {footer}
      <BottomNav />
      <Suspense fallback={null}>
        <ContactFab />
      </Suspense>
      <WishlistSync />
      <WelcomeGiftDialog />
    </SaleEventsProvider>
  );
}

/** collectionId → event map → давхардалгүй, эрэмбэлсэн slug-ууд (тогтмол render). */
function bundleEventSlugsOf(
  events: Record<string, { slug: string }>,
): string[] {
  return [...new Set(Object.values(events).map((e) => e.slug))].sort();
}
