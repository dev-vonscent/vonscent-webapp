import type { Gender } from "@/db/types";
import type { BottleStyle } from "@/lib/constants";

/** Савны өнгөний богино нэр — «Ягаан 10ml». */
export const VIAL_STYLE_SHORT: Record<BottleStyle, string> = {
  black: "Хар",
  pink: "Ягаан",
  silver: "Мөнгөлөг",
};

/**
 * Өнгө сонгох дугуйн өнгө — theme token биш, савны өөрийн (Blender рендер,
 * public/hero/vials-*) өнгө тул энд тогтмол. Dark mode-д ч ижил.
 */
export const VIAL_STYLE_SWATCH: Record<BottleStyle, string> = {
  black: "#1d1d1f",
  pink: "#c9909f",
  silver: "#c9cacd",
};

/** «Ягаан 10ml», «2ml сав», «1ml сав». */
export function vialName(v: { style: BottleStyle | null; ml: number }): string {
  return v.style ? `${VIAL_STYLE_SHORT[v.style]} ${v.ml}ml` : `${v.ml}ml сав`;
}

/**
 * Хүйсээр өгөгдмөл савны өнгө (extras-shop-plan §2.1 №1).
 *
 * ⚠ SQL-ийн `default_vial_style()` (0145)-тэй таарах ёстой — сан нь reserve,
 * зарагдах эсэхийг шийднэ, энд зөвхөн харуулах.
 */
export function defaultVialStyle(gender: Gender): BottleStyle {
  // Unisex нь хар (0219) — мөнгөлөг сав зөвхөн нэмэлт бараагаар зарагдана.
  return gender === "female" ? "pink" : "black";
}

/** 1ml, 2ml сав өнгөгүй — `vial_for()`-той ижил дүрэм. */
export function vialHasStyle(ml: number): boolean {
  return ml > 2;
}

/**
 * Бараа + хэмжээнд цутгах савны өнгө: override асаалттай бол түүний өнгө,
 * эс бөгөөс барааны сонгосон өнгө, тэр нь ч байхгүй бол хүйсээр.
 * 2ml-ээс бага бол null (өнгөгүй сав).
 */
export function vialStyleFor(input: {
  ml: number;
  gender: Gender;
  vialStyle: BottleStyle | null;
  overrideStyle?: BottleStyle | null;
}): BottleStyle | null {
  if (!vialHasStyle(input.ml)) return null;
  return (
    input.overrideStyle ?? input.vialStyle ?? defaultVialStyle(input.gender)
  );
}
