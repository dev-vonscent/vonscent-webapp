"use client";

import * as React from "react";
import { Plus, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SegmentedTabs } from "@/components/shared/segmented-tabs";
import { overview, participantStats, queuesByOffering } from "../lib/summary";
import type { FbTab } from "../lib/tabs";
import type { FbAdminData, FbOffering, FbParticipant } from "../types";
import { JoinDialog } from "./join-dialog";
import { LedgerTab } from "./ledger-tab";
import { MoneyDialog, type MoneyKind } from "./money-dialog";
import { OfferingDialog } from "./offering-dialog";
import { OfferingsTab } from "./offerings-tab";
import { OverviewTab } from "./overview-tab";
import { ParticipantDialog } from "./participant-dialog";
import { ParticipantsTab } from "./participants-tab";
import { SaleDialog } from "./sale-dialog";

type Dialog =
  | { kind: "participant"; participant: FbParticipant | null }
  | { kind: "offering"; offering: FbOffering | null }
  | { kind: "money"; participant: FbParticipant; money: MoneyKind }
  | { kind: "join"; participantId?: string; offeringId?: string }
  | { kind: "sale"; offering: FbOffering };

/**
 * Админ → Бүтэн үнэртний сан (0243). Нэг хуудас, дөрвөн таб; таб клиент дээр
 * шилжиж URL-ийг `replaceState`-ээр солино (буцахад тухайн таб).
 * Сайтын хэрэглэгчид харагдах хэсэг байхгүй — бүх үйлдлийг админ хийнэ.
 */
export function FullBottleAdmin({
  data,
  initialTab,
}: {
  data: FbAdminData;
  initialTab: FbTab;
}) {
  const [tab, setTab] = React.useState<FbTab>(initialTab);
  const [dialog, setDialog] = React.useState<Dialog | null>(null);
  const close = (open: boolean) => {
    if (!open) setDialog(null);
  };

  const queues = React.useMemo(() => queuesByOffering(data.positions), [data.positions]);
  const stats = React.useMemo(() => participantStats(data), [data]);
  const summary = React.useMemo(() => overview(data), [data]);
  const takenVariantIds = React.useMemo(
    () =>
      new Set(
        data.offerings.flatMap((o) => (o.extraVariantId ? [o.extraVariantId] : [])),
      ),
    [data.offerings],
  );

  function change(next: FbTab) {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  }

  const addParticipant = () => setDialog({ kind: "participant", participant: null });
  const addOffering = () => setDialog({ kind: "offering", offering: null });
  const action =
    tab === "offerings" ? (
      <Button onClick={addOffering}>
        <Plus className="size-4" /> Бараа нэмэх
      </Button>
    ) : tab === "participants" ? (
      <Button onClick={addParticipant}>
        <UserPlus className="size-4" /> Оролцогч нэмэх
      </Button>
    ) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Бүтэн үнэртний сан"
        tip="Оролцогчид бүтэн үнэртэнд мөнгөөрөө орж, зарагдахад үндсэн мөнгө + ашгаа авна. Санхүүгийн тайланд нөлөөлөхгүй."
        actions={action}
      />
      <SegmentedTabs
        label="Хэсэг"
        size="md"
        className="md:max-w-2xl"
        tabs={[
          { value: "overview", label: "Тойм" },
          { value: "offerings", label: "Бараа", count: data.offerings.filter((o) => o.isActive).length },
          {
            value: "participants",
            label: "Оролцогч",
            short: "Оролцогч",
            count: data.participants.filter((p) => p.isActive).length,
          },
          { value: "ledger", label: "Гүйлгээ" },
        ]}
        value={tab}
        onChange={change}
      />

      {tab === "overview" && (
        <OverviewTab
          stats={summary}
          sales={data.sales}
          offerings={data.offerings}
          participants={data.participants}
        />
      )}

      {tab === "offerings" &&
        (data.offerings.length === 0 ? (
          <EmptyState
            surface="card"
            title="Бараа алга байна."
            description="Санал болгох бүтэн үнэртэн, үнэ, ашгийн хувийг нэмнэ."
            action={<Button onClick={addOffering}>Бараа нэмэх</Button>}
          />
        ) : (
          <OfferingsTab
            offerings={data.offerings}
            participants={data.participants}
            queues={queues}
            variants={data.variants}
            sales={data.sales}
            priceHistory={data.priceHistory}
            handlers={{
              onEdit: (o) => setDialog({ kind: "offering", offering: o }),
              onJoin: (o) => setDialog({ kind: "join", offeringId: o.id }),
              onSale: (o) => setDialog({ kind: "sale", offering: o }),
            }}
          />
        ))}

      {tab === "participants" &&
        (data.participants.length === 0 ? (
          <EmptyState
            surface="card"
            title="Оролцогч алга байна."
            description="Оролцогчийг бүртгээд үлдэгдлийг нь цэнэглэнэ."
            action={<Button onClick={addParticipant}>Оролцогч нэмэх</Button>}
          />
        ) : (
          <ParticipantsTab
            participants={data.participants}
            stats={stats}
            positions={data.positions}
            ledger={data.ledger}
            offerings={data.offerings}
            queues={queues}
            handlers={{
              onEdit: (p) => setDialog({ kind: "participant", participant: p }),
              onMoney: (p, money) => setDialog({ kind: "money", participant: p, money }),
              onJoin: (p) => setDialog({ kind: "join", participantId: p.id }),
            }}
          />
        ))}

      {tab === "ledger" && (
        <LedgerTab
          ledger={data.ledger}
          participants={data.participants}
          positions={data.positions}
          offerings={data.offerings}
        />
      )}

      <ParticipantDialog
        open={dialog?.kind === "participant"}
        onOpenChange={close}
        participant={dialog?.kind === "participant" ? dialog.participant : null}
        houseTaken={data.participants.some((p) => p.isHouse)}
      />
      <OfferingDialog
        open={dialog?.kind === "offering"}
        onOpenChange={close}
        offering={dialog?.kind === "offering" ? dialog.offering : null}
        participants={data.participants}
        variants={data.variants}
        takenVariantIds={takenVariantIds}
      />
      <MoneyDialog
        open={dialog?.kind === "money"}
        onOpenChange={close}
        participant={dialog?.kind === "money" ? dialog.participant : null}
        kind={dialog?.kind === "money" ? dialog.money : "deposit"}
      />
      <JoinDialog
        open={dialog?.kind === "join"}
        onOpenChange={close}
        participants={data.participants}
        offerings={data.offerings}
        initialParticipantId={dialog?.kind === "join" ? dialog.participantId : undefined}
        initialOfferingId={dialog?.kind === "join" ? dialog.offeringId : undefined}
      />
      <SaleDialog
        open={dialog?.kind === "sale"}
        onOpenChange={close}
        offering={dialog?.kind === "sale" ? dialog.offering : null}
        queued={dialog?.kind === "sale" ? (queues.get(dialog.offering.id)?.length ?? 0) : 0}
      />
    </div>
  );
}
