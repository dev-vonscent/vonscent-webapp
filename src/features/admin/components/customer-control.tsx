"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ADMIN_POINTS_ADJUST_MAX,
  ADMIN_POINTS_NOTE_MAX,
  ROLES,
  ROLE_LABEL,
  STAFF_ROLES,
} from "@/lib/constants";
import type { UserRole } from "@/db/types";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { toast } from "@/lib/toast";
import { formatNumber } from "@/lib/format";
import { adminFetch } from "@/features/admin/lib/mutate";

type Action = "role" | "points" | "block";

const ERROR_TEXT: Record<string, string> = {
  FORBIDDEN_ROLE: "Энэ үйлдэлд super admin эрх шаардлагатай.",
  INSUFFICIENT_POINTS: "Үлдэгдлээс их оноо хасах боломжгүй.",
  UPDATE_FAILED: "Хадгалж чадсангүй. Дахин оролдоно уу.",
  SELF_CHANGE: "Өөрийнхөө эрхийг солих, өөрийгөө хориглох боломжгүй.",
};

export function CustomerControl({
  customerId,
  role,
  loyaltyPoints,
  isBlocked,
  isSelf,
  viewerIsSuperAdmin,
}: {
  customerId: string;
  role: UserRole;
  loyaltyPoints: number;
  isBlocked: boolean;
  /** Ажилтан өөрийнхөө хуудсыг үзэж байна — эрх, хориг түгжигдэнэ. */
  isSelf: boolean;
  viewerIsSuperAdmin: boolean;
}) {
  const router = useRouter();
  const [newRole, setNewRole] = React.useState<UserRole>(role);
  const [delta, setDelta] = React.useState("");
  const [note, setNote] = React.useState("");
  // Аль үйлдэл явж байгааг мэдэх — өмнө нь нэг `busy` бүх товчийг ямар ч
  // дохиогүйгээр идэвхгүй болгодог байв.
  const [pending, setPending] = React.useState<Action | null>(null);
  const [msg, setMsg] = React.useState<string | null>(null);
  const [confirm, confirmDialog] = useConfirm();

  const targetIsStaff = STAFF_ROLES.includes(role);
  const canEditRole = viewerIsSuperAdmin && !isSelf;
  const canBlock = !isSelf && (!targetIsStaff || viewerIsSuperAdmin);

  async function patch(
    action: Action,
    payload: Record<string, unknown>,
    successText: string,
  ) {
    setPending(action);
    setMsg(null);
    try {
      const res = await adminFetch(`/api/admin/customers/${customerId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        toast.success(successText);
        router.refresh();
        return true;
      }
      const code = Object.keys(ERROR_TEXT).find((k) => res.error.includes(k));
      setMsg(code ? ERROR_TEXT[code] : res.error);
      return false;
    } finally {
      setPending(null);
    }
  }

  /**
   * Ажилтны эрхэд хүрэх өөрчлөлт (ажилтнаас буулгах эсвэл ажилтан болгох)
   * нь хэн нэгний админы хандалтыг нээх / хаах тул баталгаажуулна. Энгийн
   * хэрэглэгч ↔ зочин солих нь шууд.
   */
  async function saveRole() {
    if (STAFF_ROLES.includes(role) || STAFF_ROLES.includes(newRole)) {
      const ok = await confirm({
        title: "Эрхийг солих уу?",
        description: `«${ROLE_LABEL[role]}» → «${ROLE_LABEL[newRole]}». Ажилтны эрх нь админы хэсэгт хандах эрхийг нээж эсвэл хаадаг.`,
        confirmLabel: "Эрх солих",
        destructive: STAFF_ROLES.includes(role),
      });
      if (!ok) return;
    }
    await patch(
      "role",
      { role: newRole },
      `Эрх «${ROLE_LABEL[newRole]}» боллоо.`,
    );
  }

  const deltaRaw = Number(delta);
  const deltaNum = Number.isFinite(deltaRaw) ? Math.trunc(deltaRaw) : 0;
  // Товч яагаад идэвхгүй байгааг хэлнэ — зөвхөн саарал товч үлдээхгүй.
  const deltaProblem =
    delta.trim() === ""
      ? null
      : !Number.isInteger(deltaRaw)
        ? "Бүхэл тоо оруулна уу."
        : deltaNum === 0
          ? "0-ээс өөр тоо оруулна уу."
          : Math.abs(deltaNum) > ADMIN_POINTS_ADJUST_MAX
            ? `Нэг удаад ${formatNumber(ADMIN_POINTS_ADJUST_MAX)}-аас ихийг засахгүй.`
            : loyaltyPoints + deltaNum < 0
              ? `Үлдэгдэл ${formatNumber(loyaltyPoints)} — үүнээс их хасах боломжгүй.`
              : null;
  const pointsReady = !deltaProblem && deltaNum !== 0 && note.trim().length > 0;

  /**
   * ±дүн + заавал шалтгаан (0242). Өмнө нь нийт үлдэгдлийг дарж бичдэг байсан
   * тул админ одоогийн дүнг толгойдоо бодож, яагаад зассан нь хаана ч үлддэггүй
   * байв. Шалтгаан нь V point түүхэнд харагдана.
   */
  async function savePoints() {
    if (!pointsReady) return;
    const after = loyaltyPoints + deltaNum;
    const ok = await confirm({
      title: deltaNum > 0 ? "V point нэмэх үү?" : "V point хасах уу?",
      description: `${formatNumber(loyaltyPoints)} → ${formatNumber(after)} (${deltaNum > 0 ? "+" : ""}${formatNumber(deltaNum)}). Шалтгаан: «${note.trim()}».`,
      confirmLabel: deltaNum > 0 ? "Нэмэх" : "Хасах",
      destructive: deltaNum < 0,
    });
    if (!ok) return;
    const done = await patch(
      "points",
      { pointsAdjust: { delta: deltaNum, note: note.trim() } },
      `V point ${formatNumber(after)} боллоо.`,
    );
    if (done) {
      setDelta("");
      setNote("");
    }
  }

  async function toggleBlock() {
    if (!isBlocked) {
      const ok = await confirm({
        title: "Хэрэглэгчийг хориглох уу?",
        description:
          "Хориглосон хэрэглэгч нэвтэрч, захиалга өгөх боломжгүй болно. Дараа нь буцааж нээж болно.",
        confirmLabel: "Хориглох",
        destructive: true,
      });
      if (!ok) return;
    }
    await patch(
      "block",
      { isBlocked: !isBlocked },
      isBlocked ? "Хоригоос гарлаа." : "Хэрэглэгч хоригдлоо.",
    );
  }

  const busy = pending !== null;
  const spinner = (a: Action) =>
    pending === a ? <Loader2 className="size-4 animate-spin" /> : null;

  return (
    <div className="space-y-4">
      {confirmDialog}
      <Field label="Эрх">
        <div className="flex gap-2">
          <Select
            value={newRole}
            onValueChange={(v) => setNewRole(v as UserRole)}
            disabled={!canEditRole}
          >
            <SelectTrigger aria-label="Эрх">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROLES.map((r) => (
                <SelectItem key={r} value={r}>
                  {ROLE_LABEL[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {canEditRole && (
            <Button
              variant="secondary"
              className="shrink-0"
              disabled={busy || newRole === role}
              onClick={saveRole}
            >
              {spinner("role")}
              Солих
            </Button>
          )}
        </div>
      </Field>

      <Field label="V point засах">
        <div className="space-y-2">
          <div className="flex gap-2">
            <Input
              type="number"
              inputMode="numeric"
              placeholder="+500 эсвэл −500"
              aria-label="Нэмэх (+) эсвэл хасах (−) оноо"
              value={delta}
              onChange={(e) => setDelta(e.target.value)}
            />
            <Button
              variant="secondary"
              className="shrink-0"
              disabled={busy || !pointsReady}
              onClick={savePoints}
            >
              {spinner("points")}
              Засах
            </Button>
          </div>
          <Input
            aria-label="Засах шалтгаан"
            placeholder="Шалтгаан (заавал)"
            maxLength={ADMIN_POINTS_NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {deltaProblem ? (
            <p role="alert" className="text-destructive text-xs">
              {deltaProblem}
            </p>
          ) : deltaNum !== 0 ? (
            <p className="text-muted-foreground text-xs tabular-nums">
              {formatNumber(loyaltyPoints)} →{" "}
              {formatNumber(loyaltyPoints + deltaNum)}
              {!note.trim() && " · шалтгаанаа бичнэ үү"}
            </p>
          ) : null}
        </div>
      </Field>

      {/* Хориглох нь ховор бөгөөд хор хөнөөлтэй үйлдэл — картын хамгийн тод
          товч байх ёсгүй тул outline, бусдаас тусгаарласан. */}
      <div className="border-border space-y-2 border-t pt-4">
        {canBlock ? (
          <Button
            variant="outline"
            className={
              isBlocked
                ? "w-full"
                : "border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive w-full"
            }
            disabled={busy}
            onClick={toggleBlock}
          >
            {spinner("block")}
            {isBlocked ? "Хоригоос гаргах" : "Хэрэглэгчийг хориглох"}
          </Button>
        ) : null}
        {(isSelf || !canEditRole || !canBlock) && (
          <p className="text-muted-foreground text-xs">
            {isSelf
              ? "Өөрийнхөө эрхийг солих, өөрийгөө хориглох боломжгүй."
              : "Эрх солих, ажилтныг хориглох нь зөвхөн super admin-д."}
          </p>
        )}
      </div>

      {msg && (
        <p role="alert" className="text-destructive text-sm">
          {msg}
        </p>
      )}
    </div>
  );
}
