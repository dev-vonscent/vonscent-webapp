"use client";

import * as React from "react";
import Link from "next/link";
import { Heart, ShoppingCart, Trash2, Check, ArrowRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ProductCard } from "@/features/products/components/product-card";
import { CollectionCard } from "@/features/collections/components/collection-card";
import type { Collection } from "@/features/collections/types";
import { useWishlist } from "@/features/wishlist/store";
import { useCart } from "@/features/cart/store";
import { formatPrice } from "@/lib/format";
import { trackAddToCartMany } from "@/lib/analytics";
import type { ProductDetail } from "@/lib/types";
import { isAddable, wishlistCartLines } from "@/features/wishlist/cart-lines";
import { EmptyState } from "@/components/shared/empty-state";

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

const EMPTY_IDS: string[] = [];

export default function WishlistPage() {
  const ids = useWishlist((s) => s.ids);
  const collectionIds = useWishlist((s) => s.collectionIds ?? EMPTY_IDS);
  const clearWishlist = useWishlist((s) => s.clear);
  const addToCart = useCart((s) => s.add);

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
  const inStock = items.filter(isAddable);
  const comingSoonCount = items.filter((p) => p.comingSoon).length;
  const liveBundles = bundles.filter((c) => !c.soldOut);
  // Багцын «эхлэх үнэ» ч нийтэд орно — эс бөгөөс «3 хадгалсан» гээд хоёрынх
  // нь л дүнг хэлнэ.
  const totalValue =
    inStock.reduce((sum, p) => sum + p.startingPrice, 0) +
    liveBundles.reduce((sum, c) => sum + c.startingPrice, 0);
  const savedCount = items.length + bundles.length;
  const soldOutCount =
    items.length -
    inStock.length -
    comingSoonCount +
    (bundles.length - liveBundles.length);

  const [confirmClear, setConfirmClear] = React.useState(false);
  const [addedAll, setAddedAll] = React.useState(false);
  React.useEffect(() => {
    if (!addedAll) return;
    const t = setTimeout(() => setAddedAll(false), 2500);
    return () => clearTimeout(t);
  }, [addedAll]);

  function addAllToCart() {
    const lines = wishlistCartLines(items);
    for (const line of lines) addToCart(line);
    trackAddToCartMany(
      lines.map((l) => ({
        id: l.productId,
        name: `${l.name} ${l.ml}ml`,
        brand: l.brand,
        price: l.unitPrice,
      })),
    );
    if (lines.length > 0) setAddedAll(true);
  }

  return (
    <div className="mx-auto max-w-420 px-4 pt-4 pb-10 md:px-8 md:py-10">
      <h1 className="mb-6 hidden font-serif text-2xl font-semibold tracking-tight sm:text-3xl md:block">
        Хүслийн жагсаалт
      </h1>

      {!mounted || isLoading || bundlesLoading ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-3">
              <Skeleton className="aspect-4/5 w-full" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          ))}
        </div>
      ) : items.length === 0 && bundles.length === 0 ? (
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
          {/* Action bar — summary + bulk actions */}
          <div className="border-border bg-card mb-8 flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-center gap-4">
              <div className="relative flex size-12 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-red-500/20 to-pink-500/10">
                <Heart className="size-5 fill-red-500 text-red-500" />
                <span className="bg-foreground text-background absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full px-1 text-xs font-semibold">
                  {savedCount}
                </span>
              </div>
              <div>
                <p className="leading-tight font-medium">
                  {savedCount} бараа хадгалсан
                </p>
                <p className="text-muted-foreground text-sm">
                  Нийт{" "}
                  <span className="text-foreground font-semibold">
                    {formatPrice(totalValue)}
                  </span>
                  {soldOutCount > 0 && ` · ${soldOutCount} дууссан`}
                  {comingSoonCount > 0 && ` · ${comingSoonCount} тун удахгүй`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 max-sm:w-full">
              <Button
                variant="secondary"
                size="sm"
                className="gap-2 max-sm:flex-1"
                onClick={() => setConfirmClear(true)}
              >
                <Trash2 className="size-4" /> Цэвэрлэх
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
                  className="bg-cta text-cta-foreground hover:bg-cta/90 gap-2 max-sm:flex-1"
                >
                  <Link href="/cart">
                    <Check className="size-4" /> Сагсанд нэмлээ
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              ) : (
                <Button
                  size="sm"
                  className="bg-cta text-cta-foreground hover:bg-cta/90 gap-2 max-sm:flex-1"
                  onClick={addAllToCart}
                  disabled={inStock.length === 0}
                >
                  <ShoppingCart className="size-4" />
                  Бүгдийг сагслах
                  {inStock.length > 0 && (
                    <span className="opacity-75">({inStock.length})</span>
                  )}
                </Button>
              )}
            </div>
          </div>

          {/* Багц нь өөр харьцаатай карт — усны grid-д холихгүй, дээр нь
              тусдаа хэвтээ мөр («Хямдрал» тагийнхтай ижил). */}
          {bundles.length > 0 && (
            <section aria-labelledby="wish-bundles" className="mb-8">
              <h2
                id="wish-bundles"
                className="mb-3 font-serif text-xl font-semibold tracking-tight"
              >
                Багц
              </h2>
              <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
                {bundles.map((c) => (
                  <div key={c.id} className="w-60 shrink-0 snap-start sm:w-64">
                    <CollectionCard collection={c} />
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
            {items.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
