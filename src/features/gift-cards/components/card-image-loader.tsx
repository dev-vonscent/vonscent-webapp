"use client";

import * as React from "react";
import Image from "next/image";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Дэвсгэр зурагтай картын ачаалал: зураг ирэх хүртэл загварын `bgColor`
 * (өнгөт хайрцаг) биш, энгийн skeleton бүх картыг (лого, дүн, мэндчилгээг
 * оролцуулж) дарна. Зураг ачаалагдмагц skeleton алга болно.
 *
 * `CardImageLoader` нь хүрээний дотор renderer-ийг ороож, `CardBackground`
 * (renderer-ийн `background` slot) нь context-оор «ачаалагдлаа» гэж мэдэгдэнэ.
 */
const LoadedContext = React.createContext<(() => void) | null>(null);

export function CardImageLoader({ children }: { children: React.ReactNode }) {
  const [loaded, setLoaded] = React.useState(false);
  const onLoad = React.useCallback(() => setLoaded(true), []);
  return (
    <LoadedContext.Provider value={onLoad}>
      {children}
      {!loaded && (
        <Skeleton
          aria-hidden="true"
          className="absolute inset-0 z-10 rounded-none"
        />
      )}
    </LoadedContext.Provider>
  );
}

/** Дэвсгэр зураг (`next/image`, бүтэн дүүргэнэ) — хоёр талд ижил. */
export function CardBackground({
  src,
  priority,
}: {
  src: string;
  priority?: boolean;
}) {
  const onLoad = React.useContext(LoadedContext);
  return (
    <Image
      src={src}
      alt=""
      fill
      sizes="(min-width: 768px) 600px, 100vw"
      priority={priority}
      onLoad={onLoad ?? undefined}
      // Алдаатай зураг skeleton-д мөнхөд гацахгүй — renderer-ийн overlay харагдана.
      onError={onLoad ?? undefined}
      className="object-cover"
    />
  );
}
