"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface WishlistState {
  /** Хадгалсан усны id-ууд (`wishlists`). */
  ids: string[];
  /**
   * Хадгалсан бэлэн багцын id-ууд (`collection_wishlists`, 0107). Тусдаа
   * жагсаалт: DB-д ч тусдаа хүснэгт, хуудас ч өөр картаар харуулна.
   * Хуучин persist-д байхгүй тул анхдагч нь `[]`.
   */
  collectionIds: string[];
  /**
   * Хадгалсан бэлгийн картын загварын id-ууд (`gift_card_wishlists`, 0234).
   * Хуучин persist-д байхгүй тул анхдагч нь `[]`.
   */
  giftCardIds: string[];
  /**
   * Энэ жагсаалт аль бүртгэлийнх вэ: `null` = зочны өөрөө нэмсэн (нэвтрэхэд
   * бүртгэлийнхтэй нэгтгэнэ), uuid = тэр бүртгэлийн DB-ээс ирсэн / mirror
   * хийгдэж буй жагсаалт. Сервер талын гаралт (303 form) клиентийн
   * `SIGNED_OUT`-ийг өдөөдөггүй тул дараагийн ачааллаар эзэнгүй болсон
   * жагсаалтыг үүгээр танина — эс бөгөөс өмнөх бүртгэлийн бараа зочинд
   * харагдаж, дараагийн бүртгэлийн DB-д нэгтгэгддэг байв.
   */
  owner: string | null;
  toggle: (id: string) => void;
  toggleCollection: (id: string) => void;
  toggleGiftCard: (id: string) => void;
  has: (id: string) => boolean;
  clear: () => void;
}

const flip = (list: string[], id: string) =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

type PersistedWishlist = Pick<
  WishlistState,
  "ids" | "collectionIds" | "giftCardIds" | "owner"
>;

/**
 * v0 (`owner`-гүй) жагсаалт хэнийх нь мэдэгдэхгүй: зочных ч байж болно,
 * серверээр гарсан өмнөх бүртгэлийнх ч байж болно. Сүүлийнх нь дараагийн
 * бүртгэлд нэгтгэгдэх ёсгүй тул хаяна. Нэвтэрсэн хэрэглэгчийнх нь DB-д
 * хадгалагдсан тул дараагийн merge-ээр буцаж ирнэ; зөвхөн хуучин хувилбарын
 * зочны local жагсаалт нэг удаа алга болно.
 */
export function migrateWishlist(
  persisted: unknown,
  version: number,
): PersistedWishlist {
  if (version >= 1 && persisted && typeof persisted === "object") {
    return persisted as PersistedWishlist;
  }
  return { ids: [], collectionIds: [], giftCardIds: [], owner: null };
}

export const useWishlist = create<WishlistState>()(
  persist(
    (set, get) => ({
      ids: [],
      collectionIds: [],
      giftCardIds: [],
      owner: null,
      toggle: (id) => set((s) => ({ ids: flip(s.ids, id) })),
      toggleCollection: (id) =>
        set((s) => ({ collectionIds: flip(s.collectionIds ?? [], id) })),
      toggleGiftCard: (id) =>
        set((s) => ({ giftCardIds: flip(s.giftCardIds ?? [], id) })),
      has: (id) => get().ids.includes(id),
      clear: () =>
        set({ ids: [], collectionIds: [], giftCardIds: [], owner: null }),
    }),
    { name: "vonscent-wishlist", version: 1, migrate: migrateWishlist },
  ),
);

/** Бүх жагсаалтын нийт тоо — доод цэс, бүртгэлийн тоолуур. */
export const selectWishCount = (s: WishlistState) =>
  s.ids.length + (s.collectionIds?.length ?? 0) + (s.giftCardIds?.length ?? 0);

/**
 * Нэвтрэлтийн төлөв мэдэгдэхэд local жагсаалтыг хадгалах уу, хаях уу.
 *
 * - Зочны жагсаалт (`owner === null`) — хэвээр; нэвтэрвэл одоогийн дүрмээр
 *   бүртгэлийнхтэй нэгтгэнэ (зочны нэмсэн зүйл алга болохгүй).
 * - Бүртгэлийн жагсаалт, тэр бүртгэл нь одоо нэвтэрсэн хэвээр — хэвээр.
 * - Бүртгэлийн жагсаалт, гэтэл зочин эсвэл ӨӨР бүртгэл — хаяна: тэр бүртгэлийн
 *   хувийн жагсаалт өөр хүнд харагдах, DB-д нь хуулагдах ёсгүй.
 */
export function shouldDropLocalList(
  owner: string | null | undefined,
  user: string | null,
): boolean {
  return owner != null && owner !== user;
}

/** Гарах товч дарахад — хуудас солигдохоос өмнө, анивчихгүйн тулд. */
export function forgetAccountWishlist() {
  useWishlist.getState().clear();
}
