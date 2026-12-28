"use client";

import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";
import { LOST_REASON_MAX, validateLostReason } from "@/lib/deal-stage";

export interface LostReasonDialogProps {
  open: boolean;
  dealTitle?: string;
  submitting?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (trimmedReason: string) => void | Promise<void>;
}

export function LostReasonDialog({
  open,
  dealTitle,
  submitting = false,
  error: externalError = null,
  onCancel,
  onConfirm,
}: LostReasonDialogProps) {
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setReason("");
      setTouched(false);
    }
  }, [open]);

  const validation = validateLostReason(reason);
  const showInlineError =
    touched || reason.length > LOST_REASON_MAX || (reason.length > 0 && !validation.valid);
  const displayError = externalError ?? (showInlineError ? validation.error : null);

  const handleConfirm = async () => {
    setTouched(true);
    if (!validation.valid || submitting) return;
    await onConfirm(validation.trimmed);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !submitting) onCancel();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Mark deal as lost</DialogTitle>
          <DialogDescription>
            {dealTitle
              ? `Explain why "${dealTitle}" is being moved to Closed - Lost.`
              : "Explain why this deal is being moved to Closed - Lost."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="deal-lost-reason">
              Reason for losing this deal
            </Label>
            <span
              className={
                validation.trimmed.length > LOST_REASON_MAX
                  ? "text-xs tabular-nums text-destructive"
                  : "text-xs tabular-nums text-muted-foreground"
              }
            >
              {validation.trimmed.length}/{LOST_REASON_MAX}
            </span>
          </div>
          <Textarea
            id="deal-lost-reason"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (!touched) setTouched(true);
            }}
            placeholder="Describe why this deal was lost…"
            rows={4}
            disabled={submitting}
            aria-invalid={Boolean(displayError)}
            aria-describedby={displayError ? "deal-lost-reason-error" : undefined}
          />
          {displayError ? (
            <p
              id="deal-lost-reason-error"
              className="text-xs text-destructive"
              role="alert"
            >
              {displayError}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void handleConfirm()}
            disabled={!validation.valid || submitting}
          >
            {submitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : (
              "Mark as lost"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
