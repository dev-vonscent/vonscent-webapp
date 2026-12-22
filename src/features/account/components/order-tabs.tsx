"use client";

import * as React from "react";
import {
  SegmentedTabs,
  type SegmentedTab,
} from "@/components/shared/segmented-tabs";
import { useSavedCheckouts } from "@/features/checkout/saved-checkouts";

export type OrderTabKey =
  | "all"
  | "active"
  | "saved"
  | "delivered"
  | "cancelled";

/**
 * «Миний захиалга»-ын табууд — шүүлт нь клиент дээр.
 *
 * Сервер бүх захиалгыг нэг удаа татаж, карт бүрийг нэг л удаа зурж ирүүлнэ;
 * таб солиход энд зөвхөн шүүнэ. Өмнө нь таб бүр линк байсан тул дарах бүрт
 * хуудас бүхэлдээ (auth, хугацаа дууссан захиалгын цэгцлэл, захиалга, барааны
 * зураг) серверт дахин ажиллаж, шилжилт удаан байв.
 *
 * Таб нь URL-д (`?tab=`) хэвээр — `replaceState` нь серверт хүсэлт явуулахгүй,
 * харин refresh, буцах, хуваалцсан холбоос тухайн табаа нээнэ.
 */
/**
 * «Дараа захиалах»-ын бодит тоо. Сервер хуудсыг зурах үеийн тоо
 * (`fallback`) нь устгасны дараа хуучирдаг байв («Дараа 2» хэвээр, жагсаалтад
 * ганц үлдсэн). Жагсаалттай ижил query-ээс уншина: устгал нь optimistic
 * хасна, бүтэлгүйтвэл буцааж сэргээнэ — тоо ба жагсаалт үргэлж нэг өгөгдөл.
 */
function useSavedCount(fallback: number): number {
  const { data } = useSavedCheckouts();
  return data?.length ?? fallback;
}

/** Толгойн «N захиалга» (desktop) — хадгалсны тоо нь табтай нэг эх сурвалж. */
export function OrderTotalCount({
  orders,
  savedFallback,
}: {
  orders: number;
  savedFallback: number;
}) {
  const saved = useSavedCount(savedFallback);
  return <>{orders + saved} захиалга</>;
}

export function OrderTabs({
  tabs,
  initialTab,
  orders,
  saved,
  empty,
}: {
  tabs: readonly SegmentedTab<OrderTabKey>[];
  initialTab: OrderTabKey;
  /** Серверийн эрэмбээр (төлбөр хүлээж буй нь эхэнд). */
  orders: {
    id: string;
    tab: Exclude<OrderTabKey, "all" | "saved">;
    card: React.ReactNode;
  }[];
  saved: React.ReactNode;
  empty: Record<OrderTabKey, React.ReactNode>;
}) {
  const [tab, setTab] = React.useState(initialTab);
  const serverSaved = tabs.find((t) => t.value === "saved")?.count ?? 0;
  const savedCount = useSavedCount(serverSaved);
  const liveTabs = tabs.map((t) =>
    t.value === "saved" ? { ...t, count: savedCount } : t,
  );

  function select(next: OrderTabKey) {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(window.history.state, "", url);
  }

  const shown = orders.filter((o) => tab === "all" || o.tab === tab);

  return (
    <>
      <SegmentedTabs
        label="Захиалгын ангилал"
        tabs={liveTabs}
        value={tab}
        onChange={select}
      />
      <div role="tabpanel">
        {tab === "saved" ? (
          saved
        ) : shown.length === 0 ? (
          empty[tab]
        ) : (
          <div className="space-y-4">
            {shown.map((o) => (
              <React.Fragment key={o.id}>{o.card}</React.Fragment>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
