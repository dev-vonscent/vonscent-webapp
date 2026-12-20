"use client";

import * as React from "react";
import { Gift, PenLine, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CardSide } from "../layout";
import type { GiftCardDesign, GiftCardFaceText } from "../types";
import { GiftCardFace, GiftCardMessageBackFace } from "./gift-card-face";

const SIDE_LABEL: Record<CardSide, string> = {
  front: "Нүүр",
  back: "Мэндчилгээ",
};

const SIDE_ICON: Record<CardSide, LucideIcon> = {
  front: Gift,
  back: PenLine,
};

/** Картын талуудын сонголт (pill) — сонгогдсон нь `bg-cta` (design.md §7.1). */
export function CardViewToggle<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: readonly { value: T; label: string; icon: LucideIcon }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label="Картын тал"
      className={cn("bg-secondary inline-flex rounded-full p-1", className)}
    >
      {options.map(({ value: v, label, icon: Icon }) => {
        const selected = v === value;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(v)}
            className={cn(
              // before: харагдах өндөр 32px, хүрэлтийн талбай 44px.
              "focus-visible:ring-ring relative inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold outline-none before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[''] focus-visible:ring-2",
              selected
                ? "bg-cta text-cta-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </div>
  );
}

const SIDE_OPTIONS = (Object.keys(SIDE_LABEL) as CardSide[]).map((s) => ({
  value: s,
  label: SIDE_LABEL[s],
  icon: SIDE_ICON[s],
}));

/** «Нүүр / Мэндчилгээ» сонголт. */
export function GiftCardSideToggle({
  side,
  onChange,
  className,
}: {
  side: CardSide;
  onChange: (side: CardSide) => void;
  className?: string;
}) {
  return (
    <CardViewToggle
      options={SIDE_OPTIONS}
      value={side}
      onChange={onChange}
      className={className}
    />
  );
}

/**
 * Картын хоёр тал — нүүр (`GiftCardFace`) ба мэндчилгээ
 * (`GiftCardMessageBackFace`), 3D эргэлттэй. Хоёулаа PNG
 * (`/api/gift-cards/<token>/image?side=…`)-тэй НЭГ renderer.
 *
 * Карт дээр дарахад эргэнэ (pointer-ийн товчлол — гарын/дэлгэц уншигчийн
 * хэрэглэгчид доорх toggle-оор).
 *
 * `side`/`onSideChange` өгвөл удирдлагатай (purchase маягт талбарын focus-оор
 * эргүүлнэ), үгүй бол өөрөө state-тэй (хүлээн авагчийн хуудас).
 */
export function GiftCardSides({
  design,
  text,
  side: controlled,
  onSideChange,
  priority = false,
  className,
  cardClassName,
  toggleClassName,
}: {
  design: GiftCardDesign;
  text: GiftCardFaceText;
  side?: CardSide;
  onSideChange?: (side: CardSide) => void;
  priority?: boolean;
  className?: string;
  cardClassName?: string;
  toggleClassName?: string;
}) {
  const [own, setOwn] = React.useState<CardSide>("front");
  const side = controlled ?? own;
  const setSide = (s: CardSide) => {
    setOwn(s);
    onSideChange?.(s);
  };
  const back = side === "back";

  return (
    <div className={className}>
      {/* Товчлол: toggle нь хүртээмжтэй хувилбар, энэ нь зөвхөн хулганы/хурууны. */}
      <div
        className="cursor-pointer perspective-[1600px]"
        onClick={() => setSide(back ? "front" : "back")}
      >
        <div
          className={cn(
            "relative transition-transform duration-500 ease-out transform-3d motion-reduce:transition-none",
            back && "rotate-y-180",
          )}
        >
          <div className="backface-hidden" inert={back}>
            <GiftCardFace
              design={design}
              text={text}
              priority={priority}
              className={cardClassName}
            />
          </div>
          <div
            className="absolute inset-0 rotate-y-180 backface-hidden"
            inert={!back}
          >
            <GiftCardMessageBackFace
              design={design}
              text={text}
              className={cardClassName}
            />
          </div>
        </div>
      </div>
      <div className="mt-2 flex justify-center">
        <GiftCardSideToggle
          side={side}
          onChange={setSide}
          className={toggleClassName}
        />
      </div>
    </div>
  );
}
