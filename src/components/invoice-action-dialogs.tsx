"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getApiFieldErrors, invoicesApi, type Invoice } from "@/lib/api";
import {
  invoiceDisplayNumber,
  isValidVoidReason,
  VOID_REASON_MAX,
  VOID_REASON_MIN,
} from "@/lib/invoice-actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function InvoiceDeleteDialog({
  invoice,
  open,
  onOpenChange,
  onDeleted,
  onError,
}: {
  invoice: Invoice | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: (invoice: Invoice) => void | Promise<void>;
  onError: (message: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    if (!invoice || deleting) return;
    setDeleting(true);
    try {
      await invoicesApi.delete(invoice.id);
      onOpenChange(false);
      await onDeleted(invoice);
    } catch (e) {
      onOpenChange(false);
      onError(e instanceof Error ? e.message : "Failed to delete invoice");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !deleting && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete invoice</DialogTitle>
          <DialogDescription>
            Are you sure you want to delete {invoiceDisplayNumber(invoice)}? This action
            cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={handleDelete}
            disabled={deleting}
          >
            {deleting ? "Deleting…" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function InvoiceVoidDialog({
  invoice,
  open,
  onOpenChange,
  onVoided,
  hasLivePayments: knownHasLivePayments,
  checkPaymentsOnOpen = false,
}: {
  invoice: Invoice | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onVoided: (updated: Invoice) => void | Promise<void>;
  hasLivePayments?: boolean;
  checkPaymentsOnOpen?: boolean;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [checkingPayments, setCheckingPayments] = useState(false);
  const [hasPayments, setHasPayments] = useState(Boolean(knownHasLivePayments));

  useEffect(() => {
    if (!open || !invoice) {
      return;
    }
    setReason("");
    setError(null);
    if (knownHasLivePayments) {
      setHasPayments(true);
      setCheckingPayments(false);
      return;
    }
    if (!checkPaymentsOnOpen) {
      setHasPayments(false);
      setCheckingPayments(false);
      return;
    }
    let cancelled = false;
    setCheckingPayments(true);
    setHasPayments(false);
    invoicesApi
      .getPayments(invoice.id)
      .then((res) => {
        if (!cancelled) setHasPayments(res.summary.has_live_payments);
      })
      .catch(() => {
        // The void endpoint still enforces the payment guard on submit.
      })
      .finally(() => {
        if (!cancelled) setCheckingPayments(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, invoice, knownHasLivePayments, checkPaymentsOnOpen]);

  const trimmedReason = reason.trim();
  const reasonValid = isValidVoidReason(reason);

  const handleVoid = async () => {
    if (!invoice || !reasonValid || voiding || hasPayments || checkingPayments) return;
    setVoiding(true);
    setError(null);
    try {
      const updated = await invoicesApi.void(invoice.id, trimmedReason);
      onOpenChange(false);
      setReason("");
      await onVoided(updated);
    } catch (e) {
      const fields = getApiFieldErrors(e);
      setError(
        fields.reason || (e instanceof Error ? e.message : "Failed to void invoice"),
      );
    } finally {
      setVoiding(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !voiding && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Void {invoiceDisplayNumber(invoice)}</DialogTitle>
          <DialogDescription>
            The invoice keeps its number and amounts but no longer counts as
            revenue or money owed. A linked quote can be converted again. This
            cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {checkingPayments ? (
            <p className="text-xs text-muted-foreground">Checking recorded payments…</p>
          ) : null}
          {hasPayments && invoice ? (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              This invoice has recorded payments. Void those payments before voiding the
              invoice.{" "}
              <Link
                href={`/accounts/invoices/${invoice.id}#payments`}
                className="font-medium underline"
                onClick={() => onOpenChange(false)}
              >
                View payments
              </Link>
            </div>
          ) : null}
          <Label htmlFor="void-reason">Reason</Label>
          <Textarea
            id="void-reason"
            rows={3}
            maxLength={VOID_REASON_MAX}
            value={reason}
            disabled={hasPayments}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why is this invoice being voided?"
          />
          <p className="text-xs text-muted-foreground">
            {VOID_REASON_MIN}–{VOID_REASON_MAX} characters ({trimmedReason.length})
          </p>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={voiding}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={handleVoid}
            disabled={voiding || checkingPayments || hasPayments || !reasonValid}
          >
            {voiding ? "Voiding…" : "Void invoice"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
