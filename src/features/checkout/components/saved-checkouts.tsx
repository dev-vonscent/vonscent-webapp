"use client";

import { thumbFitClass } from "@/lib/packshot";
import type { ReactNode } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Package, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/lib/toast";
import { formatDateTime, formatPrice } from "@/lib/format";
import { GIFT_CARD_DRAFT_KEY, giftDesignPath } from "@/features/gift-cards/lib";
import {
  resumeSavedCheckout,
  savedSubtotal,
  useDeleteSavedCheckout,
  useSavedCheckouts,
  type SavedCheckout,
} from "../saved-checkouts";

/**
 * «Миний захиалга» → «Дараа захиалах» табын жагсаалт (0116). Таб өөрөө
 * гарчиг тул энд гарчиггүй. Ачаалж байх үед юу ч зурахгүй; хоосон бол
 * `emptyState` (сүүлчийнхийг устгахад таб хоосон цагаан үлдэхгүй).
 */
export function SavedCheckouts({ emptyState }: { emptyState?: ReactNode }) {
  const { data: list = [], isPending } = useSavedCheckouts();
  const { mutate: remove } = useDeleteSavedCheckout();
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();

  if (isPending) return null;
  if (list.length === 0) return <>{emptyState}</>;

  // Серверээс ЭНД устгахгүй (клиент, 2026-10): checkout-оос буцаж гарсан
  // хүний хадгалсан захиалга алга болдог байв. Захиалга үүсэх, эсвэл
  // checkout дотор «Устгах» дарах үед л устна (saved-checkouts.ts).
  function resume(entry: SavedCheckout) {
    // Бэлгийн карт (0179 §8b): checkout биш — маягтаа сэргээгээд шинэ
    // захиалгаар төлнө. Захиалга үүсмэгц `savedId`-аар энэ мөр устна.
    if (entry.giftCard) {
      try {
        sessionStorage.setItem(
          GIFT_CARD_DRAFT_KEY,
          JSON.stringify({ ...entry.giftCard, savedId: entry.id }),
        );
      } catch {
        // Хувийн цонх — хоосон маягтаар нээгдэнэ.
      }
      router.push(giftDesignPath(entry.giftCard.designId));
      return;
    }
    resumeSavedCheckout(entry);
    router.push("/checkout");
  }

  function confirmRemove(entry: SavedCheckout) {
    void confirm({
      title: "Хадгалсан захиалгыг устгах уу?",
      description: "Энэ захиалга «Дараа захиалах» жагсаалтаас устана.",
      confirmLabel: "Устгах",
      cancelLabel: "Буцах",
      destructive: true,
      // Бүтэлгүйтвэл query буцааж сэргээнэ (жагсаалт + табын тоо хамт) —
      // хэрэглэгчид ч хэлнэ, эс бөгөөс карт чимээгүй буцаж гарч ирнэ.
      action: async () =>
        remove(entry.id, {
          onError: () =>
            toast.error(
              "Хадгалсан захиалгыг устгаж чадсангүй. Дахин оролдоно уу.",
            ),
        }),
    });
  }

  return (
    <section className="space-y-4">
      {confirmDialog}
      {list.map((entry) => (
        <SavedCard
          key={entry.id}
          entry={entry}
          onResume={() => resume(entry)}
          onRemove={() => confirmRemove(entry)}
        />
      ))}
    </section>
  );
}

function SavedCard({
  entry,
  onResume,
  onRemove,
}: {
  entry: SavedCheckout;
  onResume: () => void;
  onRemove: () => void;
}) {
  const lines = [
    ...entry.items.map((i) => ({
      key: i.key,
      name: `${i.brand} ${i.name}`,
      image: i.image,
      meta: `${i.ml}ml`,
      qty: i.qty,
    })),
    ...entry.collections.map((c) => ({
      key: c.key,
      name: c.name,
      image: c.image,
      meta: `${c.ml}ml`,
      qty: c.qty,
    })),
    ...entry.extras.map((e) => ({
      key: e.key,
      name: e.name,
      image: e.image,
      meta: e.label || e.categoryName,
      qty: e.qty,
    })),
    ...(entry.giftCard
      ? [
          {
            key: "gift-card",
            name: "Бэлгийн карт",
            image: `/api/gift-cards/designs/${entry.giftCard.designId}/thumb`,
            meta: `${entry.giftCard.recipientName}-д`,
            qty: 1,
          },
        ]
      : []),
  ];
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const thumbs = lines.slice(0, 4);
  const extra = lines.length - thumbs.length;
  // Нэр/хэмжээ зөвхөн бараа цөөн (≤ 2) үед — олон үед зураг ба «+N»
  // хангалттай, текст нь утсан дээр тасардаг байв («Миний захиалга»-тай ижил).
  const first = lines.length <= 2 ? lines[0] : undefined;

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-5 pb-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium">Хадгалсан захиалга</p>
            <p className="text-muted-foreground text-sm">
              {formatDateTime(entry.savedAt)} · {count} ширхэг
            </p>
          </div>
        </div>

        {/* 4 зураг + «+N» 320px дээр багтахаар утсан дээр 44px. */}
        <div className="mt-4 flex items-center gap-1.5 sm:gap-2">
          {thumbs.map((l) => (
            <div
              key={l.key}
              className="bg-secondary relative size-11 shrink-0 overflow-hidden rounded-lg sm:size-14"
            >
              {l.image ? (
                <Image
                  src={l.image}
                  alt={l.name}
                  fill
                  sizes="56px"
                  className={thumbFitClass(l.image)}
                />
              ) : (
                <span className="flex h-full items-center justify-center">
                  <Package className="text-muted-foreground size-5" />
                </span>
              )}
            </div>
          ))}
          {extra > 0 && (
            <div className="bg-secondary text-muted-foreground flex size-11 shrink-0 items-center justify-center rounded-lg text-sm font-medium sm:size-14">
              +{extra}
            </div>
          )}
          {first && (
            <div className="ml-1 min-w-0">
              <p className="text-muted-foreground truncate text-sm">
                {first.name}
                {lines.length > 1 && ` ба бусад ${lines.length - 1}`}
              </p>
              <p className="text-muted-foreground text-xs">{first.meta}</p>
            </div>
          )}
        </div>
      </CardContent>

      <div className="px-5 pb-5">
        <Separator className="my-3" />
        {/* Утсан дээр (≈300px) дүн ба хоёр том товч нэг мөрөнд багтахгүй —
            товчнууд доор нь хоёр тэнцүү баганаар; `sm`-ээс дээш нэг мөр. */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            {/* Хадгалах үеийн үнэ — захиалахад checkout одоогийн үнээр бодно. */}
            <p className="text-muted-foreground text-xs">
              {entry.giftCard ? "Картын дүн" : "Барааны дүн"}
            </p>
            <p className="text-lg font-semibold">
              {formatPrice(savedSubtotal(entry))}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={onRemove}
              className="hover:text-destructive gap-1.5"
            >
              <Trash2 className="size-4" />
              Устгах
            </Button>
            <Button
              size="lg"
              onClick={onResume}
              className="bg-cta text-cta-foreground hover:bg-cta/90"
            >
              Захиалах
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
