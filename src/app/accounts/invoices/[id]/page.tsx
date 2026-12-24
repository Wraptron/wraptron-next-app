"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { usePageTitle } from "@/contexts/page-title-context";
import { usePermission } from "@/hooks/use-permission";
import {
  getApiFieldErrors,
  invoiceLockState,
  invoicesApi,
  invoiceSettingsApi,
  type Invoice,
  type InvoiceSettings,
} from "@/lib/api";
import { InvoicePreview } from "@/components/invoice-preview";
import { InvoiceHistory } from "@/components/invoice-history";
import { InvoicePayments } from "@/components/invoice-payments";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { ArrowLeft, Ban, Loader2, Trash2 } from "lucide-react";

const VOID_REASON_MIN = 3;
const VOID_REASON_MAX = 500;

function formatVoidedAt(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value.includes("T") ? value : value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function InvoiceDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { setTitle } = usePageTitle();
  const can = usePermission();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [settings, setSettings] = useState<InvoiceSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [voidError, setVoidError] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [hasLivePayments, setHasLivePayments] = useState(false);

  const id = typeof params.id === "string" ? parseInt(params.id, 10) : NaN;

  useEffect(() => {
    if (Number.isNaN(id)) {
      setError("Invalid invoice ID");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    Promise.all([invoicesApi.getById(id), invoiceSettingsApi.get()])
      .then(([invoiceData, invoiceSettings]) => {
        setInvoice(invoiceData);
        setSettings(invoiceSettings);
      })
      .catch(() => setError("Failed to load invoice"))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (invoice) {
      setTitle(`Invoice ${invoice.invoice_number}`);
    } else {
      setTitle(null);
    }
    return () => setTitle(null);
  }, [invoice, setTitle]);

  const handleDelete = async () => {
    if (!invoice) return;
    setDeleting(true);
    try {
      await invoicesApi.delete(invoice.id);
      router.push("/accounts/invoices");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to delete invoice");
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const trimmedReason = voidReason.trim();
  const reasonValid =
    trimmedReason.length >= VOID_REASON_MIN && trimmedReason.length <= VOID_REASON_MAX;

  const handleVoid = async () => {
    if (!invoice || !reasonValid || voiding) return;
    setVoiding(true);
    setVoidError(null);
    try {
      const updated = await invoicesApi.void(invoice.id, trimmedReason);
      setInvoice(updated);
      setVoidOpen(false);
      setVoidReason("");
      setActionError(null);
    } catch (e) {
      const fields = getApiFieldErrors(e);
      setVoidError(fields.reason || (e instanceof Error ? e.message : "Failed to void invoice"));
    } finally {
      setVoiding(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Card className="max-w-md">
          <CardContent className="pt-6">
            <p className="mb-4 text-destructive">{error || "Invoice not found"}</p>
            <Link href="/accounts/invoices">
              <Button variant="outline">Back to invoices</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const lockState = invoiceLockState(invoice);
  const canDelete = can("invoices.delete") && (lockState === "draft" || lockState === "zoho");
  const canVoid = can("invoices.void") && lockState === "sent";
  const showPayments = can("payments.read") && (lockState === "sent" || lockState === "void");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-4xl px-4 py-8">
        <div className="mb-6">
          <Link href="/accounts/invoices">
            <Button variant="ghost" className="mb-4">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to invoices
            </Button>
          </Link>
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                {invoice.invoice_number}
                {lockState === "void" && (
                  <span className="rounded border border-destructive/40 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-destructive">
                    Void
                  </span>
                )}
              </h1>
              <p className="mt-1 text-muted-foreground">{invoice.customer_name}</p>
            </div>
            <div className="flex items-center gap-2">
              {canVoid && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  disabled={hasLivePayments}
                  title={hasLivePayments ? "Void the payments on this invoice first" : undefined}
                  onClick={() => {
                    setVoidError(null);
                    setVoidOpen(true);
                  }}
                >
                  <Ban className="mr-2 h-4 w-4" />
                  Void
                </Button>
              )}
              {canDelete && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete
                </Button>
              )}
            </div>
          </div>
        </div>

        {actionError && (
          <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
            {actionError}
          </div>
        )}

        {lockState === "void" && (
          <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
            <p className="font-medium text-destructive">This invoice is void.</p>
            {invoice.void_reason && <p className="mt-1">Reason: {invoice.void_reason}</p>}
            {(invoice.voided_by_name || invoice.voided_at) && (
              <p className="mt-1 text-muted-foreground">
                Voided
                {invoice.voided_by_name ? ` by ${invoice.voided_by_name}` : ""}
                {invoice.voided_at ? ` on ${formatVoidedAt(invoice.voided_at)}` : ""}
              </p>
            )}
          </div>
        )}
        {lockState === "sent" && (
          <p className="mb-4 text-sm text-muted-foreground">
            This invoice has been sent and can no longer be edited or deleted.
            {hasLivePayments
              ? " It has recorded payments; void those payments before voiding the invoice."
              : can("invoices.void") ? " Void it to cancel it." : " An owner can void it."}
          </p>
        )}

        <Card>
          <CardContent className="pt-6">
            <InvoicePreview invoice={invoice} settings={settings} />
          </CardContent>
        </Card>

        {showPayments && (
          <div className="mt-6">
            <InvoicePayments
              invoiceId={invoice.id}
              refreshKey={invoice.status}
              canRecord={can("payments.create") && lockState === "sent"}
              onLoaded={(summary) => setHasLivePayments(summary.has_live_payments)}
            />
          </div>
        )}

        <div className="mt-6">
          <InvoiceHistory invoiceId={invoice.id} refreshKey={invoice.status} />
        </div>

        <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete invoice</DialogTitle>
              <DialogDescription>
                Are you sure you want to delete {invoice.invoice_number}? This
                action cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setDeleteOpen(false)}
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

        <Dialog open={voidOpen} onOpenChange={(open) => !voiding && setVoidOpen(open)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Void {invoice.invoice_number}</DialogTitle>
              <DialogDescription>
                The invoice keeps its number and amounts but no longer counts as
                revenue or money owed. A linked quote can be converted again.
                This cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="void-reason">Reason</Label>
              <Textarea
                id="void-reason"
                rows={3}
                maxLength={VOID_REASON_MAX}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Why is this invoice being voided?"
              />
              <p className="text-xs text-muted-foreground">
                {VOID_REASON_MIN}–{VOID_REASON_MAX} characters ({trimmedReason.length})
              </p>
              {voidError && <p className="text-sm text-destructive">{voidError}</p>}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setVoidOpen(false)} disabled={voiding}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={handleVoid} disabled={voiding || !reasonValid}>
                {voiding ? "Voiding…" : "Void invoice"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
