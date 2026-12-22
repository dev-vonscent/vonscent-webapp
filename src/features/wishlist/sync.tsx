"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/browser";
import { shouldDropLocalList, useWishlist } from "./store";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Бэлгийн картын загварын id нь slug (0179, `[a-z0-9-]{2,40}`). */
const DESIGN_ID_RE = /^[a-z0-9-]{2,40}$/u;
const isUuid = (id: string) => UUID_RE.test(id);
const isDesignId = (id: string) => DESIGN_ID_RE.test(id);

/**
 * Keeps the localStorage wishlist and the `wishlists` table in step for
 * signed-in users (todo №22): on sign-in the two lists merge (union — nothing
 * a customer starred is ever dropped), then every toggle is mirrored to the
 * DB so the list follows the account across devices. Guests keep the plain
 * local list. Demo-era slug ids are skipped — the table wants product uuids.
 *
 * Audit fixes: the mirror stays OFF until the merge round-trip has finished
 * (a toggle made mid-merge is folded into the union it snapshots), and auth
 * is observed via onAuthStateChange so sign-out stops mirroring and clears
 * the local list before another account signs in on the same device.
 *
 * The signed-in user is tracked in a ref as well as in state: the sign-out
 * branch has to clear the zustand store, and doing that from inside a
 * `setUserId(prev => …)` updater ran it during React's render phase, which
 * updated every wishlist subscriber (BottomNav) mid-render — the
 * "Cannot update a component while rendering a different component" warning.
 * The ref lets the callback read the current user without an updater.
 *
 * Бэлэн багцууд (0107) нь `collection_wishlists`-д, ижил дүрмээр — тиймээс
 * merge / mirror нь хүснэгт бүрт нэг `useMirror`.
 */
export function WishlistSync() {
  const ids = useWishlist((s) => s.ids);
  const collectionIds = useWishlist((s) => s.collectionIds);
  const giftCardIds = useWishlist((s) => s.giftCardIds);
  const [userId, setUserId] = React.useState<string | null>(null);
  /** Same value as `userId`, readable from callbacks without an updater. */
  const userIdRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;

    /** Records the new auth user; drops a list that belongs to another account. */
    function applyUser(next: string | null) {
      // Sign-out (in this tab, or server-side via the 303 sign-out form, seen
      // here only on the next page load) or a different account: the local
      // list belongs to the account that left. Clearing it BEFORE `userId`
      // changes means the merge below never unions it into the new account.
      // This runs in an event callback, never inside a state updater, so
      // subscribers are notified outside of render.
      if (
        (userIdRef.current && !next) ||
        shouldDropLocalList(useWishlist.getState().owner, next)
      ) {
        useWishlist.getState().clear();
      }
      userIdRef.current = next;
      setUserId(next);
    }

    supabase.auth.getUser().then(({ data }) => {
      applyUser(data.user?.id ?? null);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      applyUser(session?.user?.id ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  useMirror({
    userId,
    list: ids,
    table: "wishlists",
    column: "product_id",
    read: () => useWishlist.getState().ids,
    write: (next) => useWishlist.setState({ ids: next }),
  });
  useMirror({
    userId,
    list: collectionIds ?? EMPTY,
    table: "collection_wishlists",
    column: "collection_id",
    read: () => useWishlist.getState().collectionIds ?? EMPTY,
    write: (next) => useWishlist.setState({ collectionIds: next }),
  });
  useMirror({
    userId,
    list: giftCardIds ?? EMPTY,
    table: "gift_card_wishlists",
    column: "design_id",
    read: () => useWishlist.getState().giftCardIds ?? EMPTY,
    write: (next) => useWishlist.setState({ giftCardIds: next }),
    valid: isDesignId,
  });

  return null;
}

const EMPTY: string[] = [];
const NOOP = () => undefined;

/** Хүснэгт бүрийн FK-ийн эх хүснэгт. */
const PARENT = {
  wishlists: "products",
  collection_wishlists: "collections",
  gift_card_wishlists: "gift_card_designs",
} as const;

/**
 * Нэг хүснэгтийн merge + mirror: нэвтрэхэд remote ∪ local, дараа нь toggle
 * бүрийг DB руу. Mirror нь тухайн хэрэглэгчийн merge дуусах хүртэл унтраалттай
 * (merge-ийн дундах toggle нь union-д орно).
 */
function useMirror({
  userId,
  list,
  table,
  column,
  read,
  write,
  valid = isUuid,
}: {
  userId: string | null;
  list: string[];
  table: keyof typeof PARENT;
  column: "product_id" | "collection_id" | "design_id";
  /** Store-ын ОДООГИЙН утга — await-ын дараа хуучин snapshot биш. */
  read: () => string[];
  write: (next: string[]) => void;
  /** DB-д бичих боломжтой id (demo slug г.м.-ийг алгасна). Анхдагч: uuid. */
  valid?: (id: string) => boolean;
}) {
  /** Mirroring is armed only after the merge for the CURRENT user finished. */
  const mergedFor = React.useRef<string | null>(null);
  const prev = React.useRef<string[]>([]);

  // Sign-out: дараагийн хэрэглэгчид merge дахин хийгдэнэ.
  React.useEffect(() => {
    if (!userId) mergedFor.current = null;
  }, [userId]);

  // One merge per signed-in user: remote ∪ local, pushed both ways.
  React.useEffect(() => {
    if (!userId || mergedFor.current === userId) return;
    const supabase = createClient();
    if (!supabase) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from(table)
        .select(column)
        .eq("user_id", userId);
      if (cancelled || error) return; // retry on next render/auth event
      const remote = (
        (data as unknown as Record<string, string>[] | null) ?? []
      ).map((r) => r[column]);
      // Union against the LIVE local list (not a pre-await snapshot), so a
      // toggle made while the fetch was in flight is preserved.
      const union = [...new Set([...read(), ...remote])];
      prev.current = union;
      mergedFor.current = userId;
      write(union);
      // From now on the local list is this account's (not a guest's).
      useWishlist.setState({ owner: userId });
      const missing = union.filter((id) => valid(id) && !remote.includes(id));
      if (!missing.length) return;
      // Устгагдсан бараа/багцын id localStorage-д үлддэг (DB-ийн мөр нь
      // cascade-аар устсан). Түүнийг дахин upsert хийвэл FK зөрчил → 409,
      // нэвтэрсэн хэрэглэгчийн хуудас ачаалах бүрт консолд алдаа гардаг байв.
      // Одоо байгаа (харагдах) мөрүүдийг л бичнэ; local жагсаалтыг хөндөхгүй —
      // түр нуугдсан бараа буцаж гарвал хүслийн жагсаалтад хэвээр байна.
      const { data: alive, error: aliveError } = await supabase
        .from(PARENT[table])
        .select("id")
        .in("id", missing);
      if (cancelled || aliveError) return;
      const existing = (alive ?? []).map((r) => r.id as string);
      if (existing.length) {
        await supabase
          .from(table)
          .upsert(existing.map((id) => ({ user_id: userId, [column]: id })));
      }
    })();
    return () => {
      cancelled = true;
    };
    // `read` / `write` нь store руу заадаг тогтмол функц — deps биш.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, table, column]);

  // Mirror later toggles — armed only once this user's merge completed.
  React.useEffect(() => {
    if (!userId || mergedFor.current !== userId) return;
    const before = prev.current;
    prev.current = list;
    const added = list.filter((i) => valid(i) && !before.includes(i));
    const removed = before.filter((i) => valid(i) && !list.includes(i));
    if (!added.length && !removed.length) return;
    const supabase = createClient();
    if (!supabase) return;
    // supabase-js-ийн query builder нь «lazy»: `then()` дуудагдахгүй бол
    // хүсэлт ОГТ явдаггүй. Өмнө нь `void builder` байсан тул нэвтэрсэн үеийн
    // ❤ товшилт DB-д хүрдэггүй — нэмсэн нь дараагийн merge-ээр л, хассан нь
    // хэзээ ч хүрэхгүй (дараагийн нэвтрэлтэд буцаж гарч ирдэг) байв.
    if (added.length) {
      void supabase
        .from(table)
        .upsert(added.map((id) => ({ user_id: userId, [column]: id })))
        .then(NOOP);
    }
    if (removed.length) {
      void supabase
        .from(table)
        .delete()
        .eq("user_id", userId)
        .in(column, removed)
        .then(NOOP);
    }
  }, [list, userId, table, column, valid]);
}
