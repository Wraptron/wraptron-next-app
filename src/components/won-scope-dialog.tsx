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
import { ScopeOfWorkChecklist } from "@/components/scope-of-work-checklist";
import { useDealScopeOptions } from "@/hooks/use-deal-scope-options";
import { Loader2 } from "lucide-react";

export interface WonScopeDialogProps {
  open: boolean;
  dealTitle?: string;
  submitting?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (selectedScope: string[]) => void | Promise<void>;
}

export function WonScopeDialog({
  open,
  dealTitle,
  submitting = false,
  error: externalError = null,
  onCancel,
  onConfirm,
}: WonScopeDialogProps) {
  const {
    options,
    loading: optionsLoading,
    error: optionsError,
    loaded: optionsLoaded,
    reload: reloadOptions,
  } = useDealScopeOptions(open);

  const [selected, setSelected] = useState<string[]>([]);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setSelected([]);
      setTouched(false);
    }
  }, [open]);

  const toggleOption = (value: string, checked: boolean) => {
    setTouched(true);
    setSelected((prev) => {
      if (checked) {
        return prev.includes(value) ? prev : [...prev, value];
      }
      return prev.filter((item) => item !== value);
    });
  };

  const canConfirm =
    optionsLoaded && !optionsError && selected.length > 0 && !submitting;

  const handleConfirm = async () => {
    setTouched(true);
    if (!canConfirm) return;
    await onConfirm(selected);
  };

  const validationError =
    touched && selected.length === 0
      ? "Select at least one scope of work option."
      : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !submitting) onCancel();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Choose scope of work</DialogTitle>
          <DialogDescription>
            {dealTitle
              ? `Select the scope of work before marking "${dealTitle}" as won.`
              : "Select the scope of work before marking this deal as won."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <ScopeOfWorkChecklist
            options={options}
            loading={optionsLoading}
            error={optionsError}
            loaded={optionsLoaded}
            selected={selected}
            disabled={submitting}
            idPrefix="won-scope"
            onToggle={toggleOption}
            onRetry={reloadOptions}
          />

          {(externalError || validationError) && (
            <p className="text-xs text-destructive" role="alert">
              {externalError || validationError}
            </p>
          )}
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
            onClick={() => void handleConfirm()}
            disabled={!canConfirm}
          >
            {submitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : (
              "Mark as won"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
