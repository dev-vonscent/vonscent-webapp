"use client";

import { thumbFitClass } from "@/lib/packshot";
import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Minus, Plus, ShoppingCart, Trash2, Undo2 } from "lucide-react";
import { GiftProgressNote } from "@/features/gifts/components/gift-progress-note";
import { Badge } from "@/components/ui/badge";
import { CartCheckbox } from "@/features/cart/components/cart-checkbox";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatPrice } from "@/lib/format";
import {
  useCart,
  selectCount,
  selectSubtotal,
  type CartItem,
} from "@/features/cart/store";
import { CartSizeSelect } from "@/features/cart/components/cart-size-select";
import { useCartSelection } from "@/features/cart/use-cart-selection";
import { useExtrasAvailability } from "@/features/extras/use-extras-availability";
import { CartExtraLine } from "@/features/extras/components/cart-extra-line";
import { SealedCartNote } from "@/features/cart/components/sealed-cart-note";
import {
  unavailableLabel,
  useCartAvailability,
} from "@/features/cart/use-cart-availability";

export function CartSheet({
  triggerVariant = "ghost",
  triggerClassName,
  label,
  labelClassName,
}: {
  triggerVariant?: ButtonProps["variant"];
  triggerClassName?: string;
  /** When set, the trigger shows this text beside the icon (nav-style). */
  label?: string;
  /** E.g. `max-md:sr-only` — a label that only shows from a breakpoint. */
  labelClassName?: string;
} = {}) {
  const items = useCart((s) => s.items);
  const setQty = useCart((s) => s.setQty);
  const remove = useCart((s) => s.remove);
  /** Сагсаар захиалахад үлдсэн «Захиалах» мөр саад болох ёсгүй. */
  const clearBuyNow = useCart((s) => s.clearBuyNow);
  const collections = useCart((s) => s.collections);
  const setCollectionQty = useCart((s) => s.setCollectionQty);
  const removeCollection = useCart((s) => s.removeCollection);
  const count = useCart(selectCount);
  const subtotal = useCart(selectSubtotal);
  const setItemSelected = useCart((s) => s.setItemSelected);
  const setCollectionSelected = useCart((s) => s.setCollectionSelected);
  const add = useCart((s) => s.add);
  const extras = useCart((s) => s.extras);
  const removeExtra = useCart((s) => s.removeExtra);

  // Сагс `localStorage`-д долоо хоногоор суудаг: хаагдсан хэмжээ, буурсан
  // үлдэгдэл энд хүртэл амьд үлдэнэ. Drawer НЭЭГДЭХЭД нэг удаа асууна.
  const [open, setOpen] = React.useState(false);
  const {
    statusOf,
    collectionStatus,
    maxQtyOf,
    maxCollectionQtyOf,
    blockedItemKeys,
    blockedCollectionKeys,
  } = useCartAvailability({ enabled: open });
  const { statusOf: extraStatusOf, blockedExtraKeys } = useExtrasAvailability({
    enabled: open,
  });
  const {
    isItemSelected,
    isCollectionSelected,
    isExtraSelected,
    setAllSelected,
    lineCount,
    selectedLineCount,
    allSelected,
    noneSelected,
  } = useCartSelection({
    blockedItemKeys,
    blockedCollectionKeys,
    blockedExtraKeys,
  });

  // Avoid hydration mismatch from persisted store.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  // Radix focuses the first tabbable child on open — which is line 1's size
  // select, where two arrow keys silently rewrite the order. Anchor focus on
  // the title instead, so nothing destructive is one keystroke away.
  const titleRef = React.useRef<HTMLHeadingElement>(null);

  // Removing a line is irreversible in the store, so the sheet holds the last
  // removed item for a few seconds and offers it back.
  const [undo, setUndo] = React.useState<CartItem | null>(null);
  const undoTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    },
    [],
  );

  function removeWithUndo(item: CartItem) {
    remove(item.key);
    setUndo(item);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndo(null), 6000);
  }

  function restore() {
    if (!undo) return;
    const { qty, ...rest } = undo;
    add(rest, qty);
    setUndo(null);
    if (undoTimer.current) clearTimeout(undoTimer.current);
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant={triggerVariant}
          size={label ? "default" : "icon"}
          // Icon-only товчинд 20px (хайлт, хонхтой ижил) — `Button` svg-г
          // 16px болгодог тул тодорхой зааж өгнө. Тексттэй (desktop nav)
          // хувилбар nav-ын бусад 16px дүрстэй ижил үлдэнэ.
          className={cn(
            "relative",
            !label && "[&_svg]:size-5",
            triggerClassName,
          )}
          // Харагдах тоо нэрэнд багтах ёстой (axe: label-content-name-mismatch).
          aria-label={mounted && count > 0 ? `Сагс, ${count}` : "Сагс"}
        >
          <ShoppingCart className="size-5" />
          {label && <span className={labelClassName}>{label}</span>}
          {mounted && count > 0 && (
            <span className="bg-foreground text-background absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full text-[10px] font-semibold">
              {count}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        className="w-full max-w-md gap-0"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          titleRef.current?.focus();
        }}
      >
        <SheetHeader>
          <SheetTitle ref={titleRef} tabIndex={-1}>
            Таны сагс {mounted && count > 0 && `(${count})`}
          </SheetTitle>
        </SheetHeader>

        {!mounted ||
        (items.length === 0 &&
          collections.length === 0 &&
          extras.length === 0) ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <ShoppingCart className="text-muted-foreground size-10" />
            <p className="text-muted-foreground text-sm text-balance">
              Сагс хоосон байна. Дуртай үнэртнээ 2ml-ээс эхлэн туршиж үзээрэй.
            </p>
            {/* Ус, багц хоёр тэнцүү зам — хэмжээ, хэлбэр нь ижил. */}
            <div className="flex w-full max-w-56 flex-col gap-2">
              <SheetClose asChild>
                <Button asChild variant="secondary" className="w-full">
                  <Link href="/catalog">Бараа үзэх</Link>
                </Button>
              </SheetClose>
              <SheetClose asChild>
                <Button asChild variant="secondary" className="w-full">
                  <Link href="/collections">Багц үзэх</Link>
                </Button>
              </SheetClose>
            </div>
          </div>
        ) : (
          <>
            {/* Хүссэн барааг л захиалахын тулд мөр тус бүр checkbox-той */}
            <label className="flex cursor-pointer items-center gap-2.5 pt-3 text-sm">
              <CartCheckbox
                checked={allSelected}
                onCheckedChange={(v) => setAllSelected(Boolean(v))}
                aria-label="Бүгдийг сонгох"
              />
              <span>Бүгдийг сонгох</span>
              <span className="text-muted-foreground text-xs tabular-nums">
                {selectedLineCount}/{lineCount}
              </span>
            </label>

            <MotionConfig reducedMotion="user">
              <div className="-mx-2 flex-1 space-y-4 overflow-y-auto px-2 py-4">
                <AnimatePresence mode="popLayout" initial={false}>
                  {/* Bundles — rendered as one grouped card each */}
                  {collections.map((c) => (
                    <motion.div
                      key={c.key}
                      layout
                      exit={{ opacity: 0, x: 48 }}
                      transition={{ duration: 0.2 }}
                      className="bg-secondary/50 rounded-lg p-3"
                    >
                      <div className="flex gap-3">
                        <CartCheckbox
                          checked={isCollectionSelected(c.key)}
                          disabled={blockedCollectionKeys.has(c.key)}
                          onCheckedChange={(v) =>
                            setCollectionSelected(c.key, Boolean(v))
                          }
                          aria-label={`${c.name} багцыг сонгох`}
                          className="mt-1 self-start"
                        />
                        <div className="bg-muted relative size-20 shrink-0 overflow-hidden rounded-md">
                          {c.image && (
                            <Image
                              src={c.image}
                              alt={c.name}
                              fill
                              sizes="64px"
                              className={thumbFitClass(c.image)}
                            />
                          )}
                        </div>
                        <div className="flex flex-1 flex-col">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-sm/tight font-medium">
                                {c.name}
                              </p>
                              <div className="mt-0.5 flex items-center gap-1.5">
                                <span className="text-muted-foreground text-xs">
                                  {c.ml}ml багц
                                </span>
                                {c.discountPct > 0 && (
                                  <Badge
                                    variant="sale"
                                    className="h-4 px-1 text-[10px]"
                                  >
                                    −{c.discountPct}%
                                  </Badge>
                                )}
                              </div>
                            </div>
                            <button
                              onClick={() => removeCollection(c.key)}
                              className="text-muted-foreground hover:text-destructive -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full md:size-9"
                              aria-label="Устгах"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Members + бэлгийн эрхийн сануулга */}
                      <ul className="text-muted-foreground mt-2 space-y-0.5 text-xs">
                        {c.members.map((m) => (
                          <li key={m.variantId} className="truncate">
                            • {m.brand} — {m.name}
                          </li>
                        ))}
                      </ul>

                      {blockedCollectionKeys.has(c.key) && (
                        <p className="text-destructive mt-1 text-xs">
                          {unavailableLabel(collectionStatus(c.key))}
                        </p>
                      )}

                      <div className="mt-2 flex items-center justify-between">
                        <div className="bg-secondary flex items-center rounded-full">
                          <button
                            className="hover:text-gold-strong flex size-11 items-center justify-center rounded-full md:size-9"
                            onClick={() => setCollectionQty(c.key, c.qty - 1)}
                            aria-label="Хасах"
                          >
                            <Minus className="size-4 md:size-3.5" />
                          </button>
                          <span className="w-8 text-center text-sm tabular-nums md:w-6">
                            {c.qty}
                          </span>
                          <button
                            className="hover:text-gold-strong flex size-11 items-center justify-center rounded-full disabled:opacity-40 md:size-9"
                            onClick={() =>
                              setCollectionQty(
                                c.key,
                                c.qty + 1,
                                maxCollectionQtyOf(c.key),
                              )
                            }
                            disabled={c.qty >= maxCollectionQtyOf(c.key)}
                            aria-label="Нэмэх"
                          >
                            <Plus className="size-4 md:size-3.5" />
                          </button>
                        </div>
                        <span className="text-sm font-medium">
                          {formatPrice(c.unitPrice * c.qty)}
                        </span>
                      </div>
                    </motion.div>
                  ))}

                  {items.map((item) => (
                    <motion.div
                      key={item.key}
                      layout
                      exit={{ opacity: 0, x: 48 }}
                      transition={{ duration: 0.2 }}
                      className="flex gap-3"
                    >
                      <CartCheckbox
                        checked={isItemSelected(item.key)}
                        disabled={blockedItemKeys.has(item.key)}
                        onCheckedChange={(v) =>
                          setItemSelected(item.key, Boolean(v))
                        }
                        aria-label={`${item.name} сонгох`}
                        className="mt-1 self-start"
                      />
                      <div className="bg-muted relative size-20 shrink-0 overflow-hidden rounded-md">
                        {item.image && (
                          <Image
                            src={item.image}
                            alt={item.name}
                            fill
                            sizes="80px"
                            className={thumbFitClass(item.image)}
                          />
                        )}
                      </div>
                      <div className="flex flex-1 flex-col">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-muted-foreground text-xs">
                              {item.brand}
                            </p>
                            <p className="text-sm/tight font-medium">
                              {item.name}
                            </p>
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <CartSizeSelect
                                itemKey={item.key}
                                slug={item.slug}
                                variantId={item.variantId}
                                ml={item.ml}
                                className="h-7 w-32 text-xs"
                              />
                            </div>
                          </div>
                          <button
                            onClick={() => removeWithUndo(item)}
                            className="text-muted-foreground hover:text-destructive -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full md:size-9"
                            aria-label="Устгах"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                        {/* Мөрийг сонголтоос гаргасан шалтгаан — тайлбаргүй
                            бол чагт нь өөрөө тайлагдсан мэт харагдана. */}
                        {blockedItemKeys.has(item.key) && (
                          <p className="text-destructive mt-1 text-xs">
                            {unavailableLabel(statusOf(item.variantId))}
                          </p>
                        )}
                        <div className="mt-auto flex items-center justify-between pt-2">
                          <div className="bg-secondary flex items-center rounded-full">
                            <button
                              className="hover:text-gold-strong flex size-11 items-center justify-center rounded-full md:size-9"
                              onClick={() => setQty(item.key, item.qty - 1)}
                              aria-label="Хасах"
                            >
                              <Minus className="size-4 md:size-3.5" />
                            </button>
                            <span className="w-8 text-center text-sm tabular-nums md:w-6">
                              {item.qty}
                            </span>
                            <button
                              className="hover:text-gold-strong flex size-11 items-center justify-center rounded-full disabled:opacity-40 md:size-9"
                              onClick={() =>
                                setQty(
                                  item.key,
                                  item.qty + 1,
                                  maxQtyOf(item.key),
                                )
                              }
                              disabled={item.qty >= maxQtyOf(item.key)}
                              aria-label="Нэмэх"
                            >
                              <Plus className="size-4 md:size-3.5" />
                            </button>
                          </div>
                          <span className="text-sm font-medium tabular-nums">
                            {formatPrice(item.unitPrice * item.qty)}
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  ))}

                  {extras.map((e) => (
                    <motion.div
                      key={e.key}
                      layout
                      exit={{ opacity: 0, x: 48 }}
                      transition={{ duration: 0.2 }}
                    >
                      <CartExtraLine
                        line={e}
                        size="sheet"
                        status={extraStatusOf(e.key)}
                        selected={isExtraSelected(e.key)}
                        onRemove={() => removeExtra(e.key)}
                      />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </MotionConfig>

            {/* Borders collapse to transparent, so the rule that separates the
                list from the money area has to be a real surface. */}
            <div className="bg-secondary -mx-6 h-px" />
            <div className="pb-safe space-y-4 pt-4">
              {undo && (
                <div className="bg-secondary flex items-center justify-between gap-2 rounded-lg pr-1 pl-3">
                  <span className="text-muted-foreground truncate text-xs">
                    «{undo.name}» устгагдлаа
                  </span>
                  <button
                    type="button"
                    onClick={restore}
                    className="text-foreground flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-medium md:h-9"
                  >
                    <Undo2 className="size-3.5" />
                    Буцаах
                  </button>
                </div>
              )}
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  {/* Сонгосон мөрийн тоо дээрх «Бүгдийг сонгох n/m»-д байгаа. */}
                  <span className="text-muted-foreground">Барааны дүн</span>
                  <span className="font-medium tabular-nums">
                    {formatPrice(subtotal)}
                  </span>
                </div>
                {/* Дүн биш: төлбөр нь хүргэлтийн бүсээс хамаарна, бүс нь
                    checkout-д хаяг сонгосны дараа л мэдэгдэнэ. Checkout-ийн
                    хураангуйтай ижил «Хаягаас хамаарна». */}
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Хүргэлт</span>
                  <span className="text-muted-foreground">
                    Хаягаас хамаарна
                  </span>
                </div>
              </div>
              <GiftProgressNote subtotal={subtotal} />
              <SealedCartNote
                extras={extras}
                isSelected={isExtraSelected}
                otherSelected={
                  items.some((i) => isItemSelected(i.key)) ||
                  collections.some((c) => isCollectionSelected(c.key)) ||
                  extras.some((e) => !e.sealed && isExtraSelected(e.key))
                }
              />
              {noneSelected ? (
                <Button
                  className="bg-cta text-cta-foreground hover:bg-cta/90 w-full"
                  size="lg"
                  disabled
                >
                  Захиалах бараагаа сонгоно уу
                </Button>
              ) : (
                <SheetClose asChild>
                  <Button
                    asChild
                    className="bg-cta text-cta-foreground hover:bg-cta/90 w-full"
                    size="lg"
                  >
                    <Link href="/checkout" onClick={clearBuyNow}>
                      Захиалах
                    </Link>
                  </Button>
                </SheetClose>
              )}
              <SheetClose asChild>
                <Button asChild variant="ghost" className="w-full">
                  <Link href="/cart">Сагс харах</Link>
                </Button>
              </SheetClose>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
