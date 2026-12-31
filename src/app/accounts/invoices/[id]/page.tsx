"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { usePageTitle } from "@/contexts/page-title-context";
import { usePermission } from "@/hooks/use-permission";
import {
  invoicesApi,
  invoiceSettingsApi,
  type Invoice,
  type InvoiceSettings,
} from "@/lib/api";
import { getInvoiceActionState, invoiceDisplayNumber } from "@/lib/invoice-actions";
import { mutateResource } from "@/lib/swr";
import { InvoicePreview } from "@/components/invoice-preview";
import { InvoiceHistory } from "@/components/invoice-history";
import { InvoicePayments } from "@/components/invoice-payments";
import { InvoiceEmailBadge } from "@/components/invoice-email-badge";
import {
  InvoiceDeleteDialog,
  InvoiceVoidDialog,
} from "@/components/invoice-action-dialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowLeft,
  Ban,
  ChevronDown,
  FileDown,
  FileText,
  Loader2,
  Mail,
  MessageCircle,
  Pencil,
  Printer,
  Share2,
  Trash2,
} from "lucide-react";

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
  const searchParams = useSearchParams();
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
  const [viewingPdf, setViewingPdf] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [hasLivePayments, setHasLivePayments] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const canNativeShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function";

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
      const label = invoiceDisplayNumber(invoice);
      setTitle(label === "Draft" ? "Draft Invoice" : `Invoice ${label}`);
    } else {
      setTitle(null);
    }
    return () => setTitle(null);
  }, [invoice, setTitle]);

  const justIssued = searchParams.get("issued") === "1";
  useEffect(() => {
    if (justIssued && invoice && invoice.invoice_number) {
      setActionMessage(`Invoice ${invoice.invoice_number} issued`);
    }
  }, [justIssued, invoice]);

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
      const refreshed = await invoicesApi.getById(invoice.id).catch(() => null);
      if (refreshed) setInvoice(refreshed);
      setRefreshTick((t) => t + 1);
      setActionError(
        e instanceof Error
          ? e.message
          : "Invoice issued, but the email could not be sent",
      );
      void mutateResource("/api/invoices");
    } finally {
      setSending(false);
    }
  };

  const handleViewPdf = async () => {
    if (!invoice || viewingPdf) return;
    setViewingPdf(true);
    setActionError(null);
    try {
      const blob = await invoicesApi.downloadPdf(invoice.id);
      const url = URL.createObjectURL(blob);
      const opened = window.open(url, "_blank", "noopener,noreferrer");
      if (!opened) {
        setActionError("Pop-up blocked. Please allow pop-ups to view the PDF.");
        URL.revokeObjectURL(url);
        return;
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to open PDF. Please try again.");
    } finally {
      setViewingPdf(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!invoice || downloadingPdf) return;
    setDownloadingPdf(true);
    setActionError(null);
    try {
      const blob = await invoicesApi.downloadPdf(invoice.id);
      const safeNumber = (invoice.invoice_number || `INV-${invoice.id}`).replace(
        /[^\w.-]+/g,
        "-",
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Invoice-${safeNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to download PDF. Please try again.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const formatShareTotal = (inv: Invoice) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
    }).format(Number(inv.total || 0));

  const handleWhatsAppShare = () => {
    if (!invoice || typeof window === "undefined") return;
    const label = invoiceDisplayNumber(invoice);
    const text = `Invoice ${label} for ${
      invoice.customer_name || "Customer"
    } - ${formatShareTotal(invoice)}\nView document: ${window.location.origin}/accounts/invoices/${invoice.id}`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  const handleEmailShare = () => {
    if (!invoice || typeof window === "undefined") return;
    const orgName = settings?.company_name || "Wraptron";
    const label = invoiceDisplayNumber(invoice);
    const subject = `Invoice ${label} from ${orgName}`;
    const body = `Dear ${invoice.customer_name || "Customer"},\n\nPlease review invoice ${label}.\nTotal Amount: ${formatShareTotal(invoice)}\n\nView document:\n${
      window.location.origin
    }/accounts/invoices/${invoice.id}\n\nRegards,\n${orgName}`;
    window.location.href = `mailto:?subject=${encodeURIComponent(
      subject,
    )}&body=${encodeURIComponent(body)}`;
  };

  const handleNativeShare = async () => {
    if (!invoice || !canNativeShare) return;
    const label = invoiceDisplayNumber(invoice);
    try {
      await navigator.share({
        title: `Invoice ${label}`,
        text: `Invoice ${label} for ${
          invoice.customer_name || "Customer"
        } - ${formatShareTotal(invoice)}`,
        url: `${window.location.origin}/accounts/invoices/${invoice.id}`,
      });
    } catch {
      // User cancelled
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
      <div className="mx-auto max-w-4xl px-4 py-8 print:max-w-none print:p-0">
        <div className="mb-6 print:hidden">
          <Link href="/accounts/invoices">
            <Button variant="ghost" className="mb-4">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to invoices
            </Button>
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold">
                {invoiceDisplayNumber(invoice)}
                {lockState === "draft" && invoice.invoice_number && (
                  <Badge variant="outline">Draft</Badge>
                )}
                {lockState === "sent" && (
                  <>
                    <Badge variant="secondary">Issued</Badge>
                    <InvoiceEmailBadge invoice={invoice} />
                  </>
                )}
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
                    : invoice.last_email_status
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
              <DropdownMenu>
                <div
                  className="inline-flex rounded-md shadow-xs"
                  title={!actions.canPrintPdfShare ? "Available after the invoice is issued" : undefined}
                >
                  <Button
                    type="button"
                    size="sm"
                    disabled={!actions.canPrintPdfShare}
                    onClick={() => window.print()}
                    className="rounded-r-none border-r border-primary-foreground/20"
                  >
                    <Printer className="h-4 w-4" />
                    <span>Print</span>
                  </Button>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!actions.canPrintPdfShare}
                      className="rounded-l-none px-2"
                      aria-label="Print, PDF and share options"
                      title={
                        !actions.canPrintPdfShare
                          ? "Available after the invoice is issued"
                          : "Print, PDF and share options"
                      }
                    >
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                </div>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem
                    onClick={() => window.print()}
                    disabled={!actions.canPrintPdfShare}
                  >
                    <Printer className="mr-2 h-4 w-4" />
                    Print Document
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={handleViewPdf}
                    disabled={!actions.canPrintPdfShare || viewingPdf}
                  >
                    <FileText className="mr-2 h-4 w-4" />
                    {viewingPdf ? "Opening PDF..." : "View PDF"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={handleDownloadPdf}
                    disabled={!actions.canPrintPdfShare || downloadingPdf}
                  >
                    <FileDown className="mr-2 h-4 w-4" />
                    {downloadingPdf ? "Generating PDF..." : "Download PDF"}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleWhatsAppShare}
                    disabled={!actions.canPrintPdfShare}
                  >
                    <MessageCircle className="mr-2 h-4 w-4 text-emerald-600" />
                    Share via WhatsApp
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={handleEmailShare}
                    disabled={!actions.canPrintPdfShare}
                  >
                    <Mail className="mr-2 h-4 w-4 text-blue-600" />
                    Share via Email
                  </DropdownMenuItem>
                  {canNativeShare && (
                    <DropdownMenuItem
                      onClick={handleNativeShare}
                      disabled={!actions.canPrintPdfShare}
                    >
                      <Share2 className="mr-2 h-4 w-4 text-purple-600" />
                      Share to Apps...
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>

        {actionError && (
          <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700 print:hidden">
            {actionError}
          </div>
        )}

        {actionMessage && (
          <div className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800 print:hidden dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
            {actionMessage}
          </div>
        )}

        {lockState === "void" && (
          <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm print:hidden">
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
          <p className="mb-4 text-sm text-muted-foreground print:hidden">
            This invoice has been issued and can no longer be edited or deleted.
            {hasLivePayments
              ? " It has recorded payments; void those payments before voiding the invoice."
              : can("invoices.void") ? " Void it to cancel it." : " An owner can void it."}
          </p>
        )}

        <InvoicePreview invoice={invoice} settings={settings} />

        {showPayments && (
          <div id="payments" className="mt-6 scroll-mt-20 print:hidden">
            <InvoicePayments
              invoiceId={invoice.id}
              refreshKey={refreshKey}
              canRecord={actions.canRecordPayment}
              onLoaded={(summary) => setHasLivePayments(summary.has_live_payments)}
            />
          </div>
        )}

        <div className="mt-6 print:hidden">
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
            setActionMessage(`Voided ${invoiceDisplayNumber(updated)}`);
            setRefreshTick((t) => t + 1);
            void mutateResource("/api/invoices");
          }}
        />
      </div>
    </div>
  );
}
