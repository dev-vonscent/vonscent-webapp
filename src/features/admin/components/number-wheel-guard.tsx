"use client";

import { useEffect } from "react";

/**
 * Focus-тэй `<input type="number">` дээр хулганы дугуй (scroll) эргүүлэхэд
 * хөтөч утгыг ±1-ээр өөрчилдөг — үнэ засаад хуудсаа гүйлгэхэд 18000 → 17998
 * болох эрсдэлтэй. Дугуй эргэхэд input-ийг blur хийснээр утга хөдлөхгүй,
 * харин хуудас ердийнхөөрөө гүйнэ. Админы бүх input-д (dialog-ийг оролцуулаад)
 * нэг listener-ээр.
 */
export function NumberWheelGuard() {
  useEffect(() => {
    function onWheel(e: WheelEvent) {
      const el = e.target;
      if (
        el instanceof HTMLInputElement &&
        el.type === "number" &&
        el === document.activeElement
      ) {
        el.blur();
      }
    }
    // ↑/↓ товч ч мөн адил ±1 хийдэг — үнийг зөвхөн гараар бичнэ.
    function onKeyDown(e: KeyboardEvent) {
      const el = e.target;
      if (
        el instanceof HTMLInputElement &&
        el.type === "number" &&
        (e.key === "ArrowUp" || e.key === "ArrowDown")
      ) {
        e.preventDefault();
      }
    }
    document.addEventListener("wheel", onWheel, { passive: true });
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("wheel", onWheel);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);
  return null;
}
