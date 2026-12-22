"use client";

import * as React from "react";
import Link from "next/link";
import { Heart, ShoppingCart, Trash2, Check, ArrowRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ProductGrid } from "@/features/products/components/product-grid";
import {
  collectionItem,
  productItem,
  type RailItem,
} from "@/features/products/rail";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { Collection } from "@/features/collections/types";
import { useWishlist } from "@/features/wishlist/store";
import { useCart } from "@/features/cart/store";
import { formatPrice } from "@/lib/format";
import { trackAddToCartMany } from "@/lib/analytics";
import type { ProductDetail } from "@/lib/types";
import {
  cheapestBundlePrice,
  wishlistBundleLines,
  wishlistCartLines,
} from "@/features/wishlist/cart-lines";
import { EmptyState } from "@/components/shared/empty-state";
import { useFeatureFlag } from "@/components/feature-flags";
import { GiftCardListCard } from "@/features/gift-cards/components/gift-card-list-card";
import type { GiftCardDesign } from "@/features/gift-cards/types";

async function fetchDetails(ids: string[]): Promise<ProductDetail[]> {
  if (!ids.length) return [];
  // `upcoming=1`: «Тун удахгүй» ус (0125) ч хадгалагдсан хэвээр харагдана —
  // үгүй бол зүрх дарсан ус жагсаалтаас алга болно.
  const res = await fetch(
    `/api/products?ids=${ids.join(",")}&details=1&upcoming=1`,
  );
  if (!res.ok) return [];
  const data = (await res.json()) as { items: ProductDetail[] };
  return data.items;
}

/** Хадгалсан бэлэн багцууд (0107) — идэвхгүй болсон нь буцахгүй. */
async function fetchCollections(ids: string[]): Promise<Collection[]> {
  if (!ids.length) return [];
  const res = await fetch(`/api/collections?ids=${ids.join(",")}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { items: Collection[] };
  return data.items;
}

/** Хадгалсан бэлгийн картын загварууд (0234) — идэвхгүй болсон нь буцахгүй. */
async function fetchGiftCards(ids: string[]): Promise<GiftCardDesign[]> {
  if (!ids.length) return [];
  const res = await fetch(`/api/gift-cards/designs?ids=${ids.join(",")}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { items: GiftCardDesign[] };
  return data.items;
}

const EMPTY_IDS: string[] = [];

/**
 * Каталог хажуудаа 288px шүүлтүүртэй тул card нарийн. Энд шүүлтүүргүй —
 * ижил баганын тоогоор card ~30% том болдог байсан. Нэг багана нэмж
 * каталогийн card-ын хэмжээтэй тэнцүүлнэ (1440px: ~270px).
 */
const WIDE_GRID = "lg:grid-cols-5 2xl:grid-cols-6";

/**
 * Зүрхээ дарж нэг бараа хасахад «Буцаах» toast — хасагдсан card шууд
 * алга болдог тул санамсаргүй даралтыг буцаах гарц. Байрлалыг нь сэргээнэ.
 * Бүгдийг цэвэрлэх (баталгаажуулах цонхтой) энд хамаарахгүй.
 */
function useUndoRemoval(ids: string[], collectionIds: string[]) {
  const prev = React.useRef<{ ids: string[]; collectionIds: string[] }>(null);
  React.useEffect(() => {
    const before = prev.current;
    prev.current = { ids, collectionIds };
    if (!before) return;
    const lost = (a: string[], b: string[]) =>
      a.length === b.length + 1 ? a.find((x) => !b.includes(x)) : undefined;
    const productId = lost(before.ids, ids);
    const collectionId =
      before.ids.length === ids.length
        ? lost(before.collectionIds, collectionIds)
        : undefined;
    if (productId && before.collectionIds.length === collectionIds.length) {
      const at = before.ids.indexOf(productId);
      toast.undo("Хүслийн жагсаалтаас хасагдлаа", () =>
        useWishlist.setState((s) =>
          s.ids.includes(productId)
            ? s
            : { ids: [...s.ids.slice(0, at), productId, ...s.ids.slice(at)] },
        ),
      );
    } else if (collectionId) {
      const at = before.collectionIds.indexOf(collectionId);
      toast.undo("Хүслийн жагсаалтаас хасагдлаа", () =>
        useWishlist.setState((s) => {
          const list = s.collectionIds ?? [];
          return list.includes(collectionId)
            ? s
            : {
                collectionIds: [
                  ...list.slice(0, at),
                  collectionId,
                  ...list.slice(at),
                ],
              };
        }),
      );
    }
  }, [ids, collectionIds]);
}

export default function WishlistPage() {
  const ids = useWishlist((s) => s.ids);
  const collectionIds = useWishlist((s) => s.collectionIds ?? EMPTY_IDS);
  const giftCardIds = useWishlist((s) => s.giftCardIds ?? EMPTY_IDS);
  const giftCardsEnabled = useFeatureFlag("gift_cards");
  const cutoutOn = useFeatureFlag("packshot_cutout");
  const clearWishlist = useWishlist((s) => s.clear);
  const addToCart = useCart((s) => s.add);
  const addCollection = useCart((s) => s.addCollection);

  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  const { data, isLoading } = useQuery({
    queryKey: ["wishlist-details", ids],
    queryFn: () => fetchDetails(ids),
    enabled: mounted,
  });

  const { data: bundleData, isLoading: bundlesLoading } = useQuery({
    queryKey: ["wishlist-collections", collectionIds],
    queryFn: () => fetchCollections(collectionIds),
    enabled: mounted,
  });
  const { data: giftCardData, isLoading: giftCardsLoading } = useQuery({
    queryKey: ["wishlist-gift-cards", giftCardIds],
    queryFn: () => fetchGiftCards(giftCardIds),
    enabled: mounted && giftCardsEnabled,
  });
  // Туг хаалттай бол хадгалсан карт харагдахгүй (query ажиллахгүй).
  const giftCards = React.useMemo(() => {
    const map = new Map((giftCardData ?? []).map((d) => [d.id, d]));
    return giftCardIds
      .map((id) => map.get(id))
      .filter(Boolean) as GiftCardDesign[];
  }, [giftCardData, giftCardIds]);

  const bundles = React.useMemo(() => {
    const map = new Map((bundleData ?? []).map((c) => [c.id, c]));
    return collectionIds
      .map((id) => map.get(id))
      .filter(Boolean) as Collection[];
  }, [bundleData, collectionIds]);

  // Keep the original wishlist order (store ids drive the layout).
  const items = React.useMemo(() => {
    const map = new Map((data ?? []).map((p) => [p.id, p]));
    return ids.map((id) => map.get(id)).filter(Boolean) as ProductDetail[];
  }, [data, ids]);

  // «Тун удахгүй» ус (0125) нь `soldOut` боловч дууссан биш — ирэхийг
  // хүлээж байна. Тоонд тусад нь, сагслахаас хасна.
  const comingSoonCount = items.filter((p) => p.comingSoon).length;

  // «Бүгдийг сагслах» яг юу нэмэхийг нэг газраас: ус, багц бүрийн хамгийн
  // хямд авч болох хэмжээ. Тоо, нийт дүн хоёулаа эндээс — товч дээрх тоо,
  // толгой хэсгийн дүн, сагсанд очих дүн гурав зөрөхгүй.
  const productLines = React.useMemo(
    () => wishlistCartLines(items, cutoutOn),
    [items, cutoutOn],
  );
  const bundleLines = React.useMemo(
    () => wishlistBundleLines(bundles, cutoutOn),
    [bundles, cutoutOn],
  );
  const addableCount = productLines.length + bundleLines.length;
  const totalValue =
    productLines.reduce((sum, l) => sum + l.unitPrice, 0) +
    bundleLines.reduce((sum, l) => sum + l.unitPrice, 0);
  const savedCount = items.length + bundles.length + giftCards.length;
  const soldOutCount =
    items.length + bundles.length - addableCount - comingSoonCount;

  // Авч болох нь эхэнд, «тун удахгүй», дууссан нь төгсгөлд. Бүлэг дотроо
  // хадгалсан дараалал (багц эхэнд) хэвээр.
  const gridItems = React.useMemo(() => {
    const live = new Set<string>([
      ...productLines.map((l) => l.productId),
      ...bundles.filter((c) => cheapestBundlePrice(c)).map((c) => c.id),
    ]);
    const rank = (it: RailItem) => {
      const id = it.kind === "product" ? it.product.id : it.collection.id;
      if (live.has(id)) return 0;
      return it.kind === "product" && it.product.comingSoon ? 1 : 2;
    };
    return [...bundles.map(collectionItem), ...items.map(productItem)]
      .map((it, i) => ({ it, i, r: rank(it) }))
      .sort((x, y) => x.r - y.r || x.i - y.i)
      .map((x) => x.it);
  }, [bundles, items, productLines]);

  useUndoRemoval(ids, collectionIds);

  const [confirmClear, setConfirmClear] = React.useState(false);
  const [addedAll, setAddedAll] = React.useState(false);
  React.useEffect(() => {
    if (!addedAll) return;
    const t = setTimeout(() => setAddedAll(false), 2500);
    return () => clearTimeout(t);
  }, [addedAll]);

  function addAllToCart() {
    for (const line of productLines) addToCart(line);
    for (const line of bundleLines) addCollection(line);
    trackAddToCartMany([
      ...productLines.map((l) => ({
        id: l.productId,
        name: `${l.name} ${l.ml}ml`,
        brand: l.brand,
        price: l.unitPrice,
      })),
      ...bundleLines.map((l) => ({
        id: l.collectionId ?? l.slug,
        name: `${l.name} ${l.ml}ml`,
        brand: "vonscent",
        price: l.unitPrice,
      })),
    ]);
    if (addableCount > 0) setAddedAll(true);
  }

  return (
    <div className="mx-auto max-w-420 px-4 pt-4 pb-10 md:px-8 md:py-10">
      <h1 className="mb-6 hidden font-serif text-2xl font-semibold tracking-tight sm:text-3xl md:block">
        Хүслийн жагсаалт
      </h1>

      {!mounted || isLoading || bundlesLoading || giftCardsLoading ? (
        <div
          className={cn(
            "grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3",
            WIDE_GRID,
          )}
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-3">
              <Skeleton className="aspect-4/5 w-full" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          ))}
        </div>
      ) : savedCount === 0 ? (
        // Утсан дээр хоосон төлөв дэлгэцийн дунд — толгой, доод цэсийн
        // хоорондох зайд босоогоор голлоно («Миний багцууд»-тай ижил).
        <div className="flex flex-col justify-center max-md:min-h-[calc(100svh-15rem)]">
          <EmptyState
            size="lg"
            icon={Heart}
            title="Хүслийн жагсаалт хоосон байна"
            description={
              <>
                Барааны зурган дээрх{" "}
                <Heart className="inline size-3.5 align-[-2px]" aria-hidden />{" "}
                тэмдгийг дарж дуртай үнэртнээ хадгалаарай.
              </>
            }
            action={
              <Button asChild>
                <Link href="/catalog">Бараа үзэх</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <>
          {/* Зөвхөн бэлгийн карт хадгалсан бол (сагсанд ордоггүй) энэ мөр
              хэрэггүй. Action bar — summary + bulk actions. «Цэвэрлэх» нь баруун дээд
              буланд жижиг icon: үндсэн үйлдэл «Бүгдийг сагслах»-тай ижил
              жинтэй байж санамсаргүй дарагдах ёсгүй. */}
          {gridItems.length > 0 && (
            <div className="bg-card relative mb-8 flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 sm:pr-16">
              <div className="flex items-center gap-4 pr-10 sm:pr-0">
                <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-red-500/15">
                  <Heart className="size-5 fill-red-500 text-red-500" />
                </div>
                <div>
                  <p className="leading-tight font-medium">
                    {items.length + bundles.length} бараа хадгалсан
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {addableCount > 0 ? (
                      <>
                        Нийт{" "}
                        <span className="text-foreground font-semibold">
                          {formatPrice(totalValue)}
                        </span>
                      </>
                    ) : (
                      "Сагслах боломжтой бараа алга"
                    )}
                    {soldOutCount > 0 && ` · ${soldOutCount} дууссан`}
                    {comingSoonCount > 0 && ` · ${comingSoonCount} тун удахгүй`}
                  </p>
                  {addableCount > 0 && (
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      Хамгийн бага хэмжээгээр · сагсанд сольж болно
                    </p>
                  )}
                </div>
              </div>

              <Button
                variant="ghost"
                size="icon"
                aria-label="Жагсаалтыг цэвэрлэх"
                title="Жагсаалтыг цэвэрлэх"
                className="text-muted-foreground hover:text-foreground absolute top-3 right-3 sm:top-1/2 sm:-translate-y-1/2"
                onClick={() => setConfirmClear(true)}
              >
                <Trash2 className="size-4" />
              </Button>
              <ConfirmDialog
                open={confirmClear}
                onOpenChange={setConfirmClear}
                title="Жагсаалтыг цэвэрлэх үү?"
                description="Хадгалсан бүх бараа устгагдана. Энэ үйлдлийг буцаах боломжгүй."
                confirmLabel="Цэвэрлэх"
                destructive
                onConfirm={clearWishlist}
              />

              {addedAll ? (
                <Button
                  asChild
                  size="sm"
                  className="bg-cta text-cta-foreground hover:bg-cta/90 gap-2 max-sm:w-full"
                >
                  <Link href="/cart">
                    <Check className="size-4" /> Сагсанд нэмлээ
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              ) : (
                <Button
                  size="sm"
                  className="bg-cta text-cta-foreground hover:bg-cta/90 gap-2 max-sm:w-full"
                  onClick={addAllToCart}
                  disabled={addableCount === 0}
                >
                  <ShoppingCart className="size-4" />
                  Бүгдийг сагслах
                  {addableCount > 0 && (
                    <span className="opacity-75">({addableCount})</span>
                  )}
                </Button>
              )}
            </div>
          )}

          {/* Ус, багц нэг grid-д, каталогийн rail card-аар (багц эхэнд). */}
          {gridItems.length > 0 && (
            <ProductGrid items={gridItems} className={WIDE_GRID} />
          )}

          {/* Бэлгийн карт сагсанд ордоггүй (шууд төлбөр) — тусдаа хэсэг,
              картын хэвтээ харьцаатай grid. */}
          {giftCards.length > 0 && (
            <section
              aria-labelledby="wishlist-gift-cards"
              className={cn(gridItems.length > 0 && "mt-12")}
            >
              <h2
                id="wishlist-gift-cards"
                className="mb-4 text-lg font-semibold tracking-tight"
              >
                Бэлгийн карт
              </h2>
              <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
                {giftCards.map((d) => (
                  <GiftCardListCard key={d.id} design={d} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
