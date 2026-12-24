"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { usePageTitle } from "@/contexts/page-title-context";
import { usePermission } from "@/hooks/use-permission";
import {
  invoicesApi,
  invoiceSettingsApi,
  type Invoice,
  type InvoiceSettings,
} from "@/lib/api";
import { getInvoiceActionState } from "@/lib/invoice-actions";
import { mutateResource } from "@/lib/swr";
import { InvoicePreview } from "@/components/invoice-preview";
import { InvoiceHistory } from "@/components/invoice-history";
import { InvoicePayments } from "@/components/invoice-payments";
import {
  InvoiceDeleteDialog,
  InvoiceVoidDialog,
} from "@/components/invoice-action-dialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, Ban, Loader2, Mail, Pencil, Trash2 } from "lucide-react";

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
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [hasLivePayments, setHasLivePayments] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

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

  const handleSend = async () => {
    if (!invoice || sending) return;
    setSending(true);
    setActionError(null);
    setActionMessage(null);
    try {
      const result = await invoicesApi.send(invoice.id);
      const refreshed = await invoicesApi.getById(invoice.id);
      setInvoice(refreshed);
      setRefreshTick((t) => t + 1);
      setActionMessage(`Invoice emailed to ${result.sent_to}`);
      void mutateResource("/api/invoices");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to send invoice");
    } finally {
      setSending(false);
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

  const actions = getInvoiceActionState(
    invoice,
    {
      canRead: true,
      canUpdate: can("invoices.update"),
      canDelete: can("invoices.delete"),
      canVoid: can("invoices.void"),
      canReadPayments: can("payments.read"),
      canCreatePayments: can("payments.create"),
    },
    { hasLivePayments },
  );
  const { lockState } = actions;
  const showPayments = actions.canViewPayments;
  const canReadSales = can("sales.read");
  const refreshKey = `${invoice.status ?? ""}-${refreshTick}`;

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
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold">
                {invoice.invoice_number}
                {lockState === "draft" && <Badge variant="outline">Draft</Badge>}
                {lockState === "void" && (
                  <span className="rounded border border-destructive/40 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-destructive">
                    Void
                  </span>
                )}
                {invoice.quote_id ? (
                  canReadSales ? (
                    <Link
                      href={`/sales/quotes/${invoice.quote_id}/preview`}
                      className="rounded border border-border px-2 py-0.5 font-mono text-xs font-medium text-primary hover:underline"
                    >
                      {invoice.quote_number || "Quote"}
                    </Link>
                  ) : (
                    <Badge variant="outline" className="font-mono text-xs">
                      {invoice.quote_number || "Quote"}
                    </Badge>
                  )
                ) : null}
              </h1>
              <p className="mt-1 text-muted-foreground">{invoice.customer_name}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {actions.canEdit && (
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/invoices/${invoice.id}/edit`}>
                    <Pencil className="mr-2 h-4 w-4" />
                    Edit
                  </Link>
                </Button>
              )}
              {actions.canSend && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={sending}
                  onClick={handleSend}
                >
                  <Mail className="mr-2 h-4 w-4 text-blue-600" />
                  {sending
                    ? "Sending…"
                    : lockState === "sent"
                      ? "Resend email"
                      : "Send email"}
                </Button>
              )}
              {actions.canVoid && (
                <span title={actions.voidDisabledReason ?? undefined}>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    disabled={actions.voidDisabled}
                    onClick={() => setVoidOpen(true)}
                  >
                    <Ban className="mr-2 h-4 w-4" />
                    Void
                  </Button>
                </span>
              )}
              {actions.canDelete && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-red-600 hover:text-red-700"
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

        {actionMessage && (
          <div className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
            {actionMessage}
          </div>
        )}

        {lockState === "void" && (
          <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
            <p className="font-medium text-destructive">
              This invoice is void and can no longer be edited, emailed, or deleted.
            </p>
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
          <div id="payments" className="mt-6 scroll-mt-20">
            <InvoicePayments
              invoiceId={invoice.id}
              refreshKey={refreshKey}
              canRecord={actions.canRecordPayment}
              onLoaded={(summary) => setHasLivePayments(summary.has_live_payments)}
            />
          </div>
        )}

        <div className="mt-6">
          <InvoiceHistory invoiceId={invoice.id} refreshKey={refreshKey} />
        </div>

        <InvoiceDeleteDialog
          invoice={invoice}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          onDeleted={() => {
            void mutateResource("/api/invoices");
            router.push("/accounts/invoices");
          }}
          onError={(message) => setActionError(message)}
        />

        <InvoiceVoidDialog
          invoice={invoice}
          open={voidOpen}
          onOpenChange={setVoidOpen}
          hasLivePayments={hasLivePayments}
          onVoided={(updated) => {
            setInvoice(updated);
            setActionError(null);
            setActionMessage(`Voided ${updated.invoice_number}`);
            setRefreshTick((t) => t + 1);
            void mutateResource("/api/invoices");
          }}
        />
      </div>
    </div>
  );
}
