"use client";

import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/shared/loading-button";

/** Маягтын доод мөр: алдаа, «Болих», үндсэн товч. */
export function DialogActions({
  busy,
  error,
  submitLabel,
  onCancel,
}: {
  busy: boolean;
  error?: string;
  submitLabel: string;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>
          Болих
        </Button>
        <LoadingButton type="submit" loading={busy}>
          {submitLabel}
        </LoadingButton>
      </div>
    </div>
  );
}
