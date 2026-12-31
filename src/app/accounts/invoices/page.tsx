"use client";

import { PageShell } from "@/components/page-shell";
import { cn } from "@/lib/utils";
import React, { useMemo, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePageTitle } from "@/contexts/page-title-context";
import { usePermission } from "@/hooks/use-permission";
import { invoiceLockState, invoicesApi, type Invoice } from "@/lib/api";
import {
  getInvoiceActionState,
  invoiceDisplayNumber,
  invoiceStatusKey,
  type InvoicePermissionFlags,
} from "@/lib/invoice-actions";
import { InvoiceEmailBadge } from "@/components/invoice-email-badge";
import {
  InvoiceDeleteDialog,
  InvoiceVoidDialog,
} from "@/components/invoice-action-dialogs";
import {
  CollectionView,
  type CollectionColumn,
  type CollectionItem,
} from "@/components/collection-view";
import {
  CollectionKanbanView,
  type CollectionKanbanColumn,
} from "@/components/collection-kanban-view";
import {
  CollectionPageToolbar,
  useCollectionViewMode,
  type CollectionViewMode,
} from "@/components/collection-page-toolbar";
import { useCollectionPageFilters } from "@/components/collection-page-filters";
import { useCollectionData } from "@/hooks/use-collection-data";
import { mutateResource } from "@/lib/swr";
import { getCollectionFilterDefinitions } from "@/lib/collection-filter-definitions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Ban,
  Banknote,
  Eye,
  Mail,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";

const STATUS_FILTER_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Issued" },
  { value: "partially_paid", label: "Partially paid" },
  { value: "paid", label: "Paid" },
  { value: "overdue", label: "Overdue" },
] as const;

const LIST_LIMIT = 500;

const KANBAN_COLUMNS: CollectionKanbanColumn[] = [
  { id: "paid", label: "Paid" },
  { id: "draft", label: "Draft" },
  { id: "overdue", label: "Overdue" },
  { id: "due_soon", label: "Due soon" },
  { id: "upcoming", label: "Upcoming" },
  { id: "no_due", label: "No due date" },
];

const CLOSED_STATUSES = new Set(["paid", "void"]);

function todayDateString(): string {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateOnly(value?: string | null): string | null {
  if (!value?.trim()) return null;
  const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

function daysBetween(from: string, to: string): number {
  const [fromYear, fromMonth, fromDay] = from.split("-").map(Number);
  const [toYear, toMonth, toDay] = to.split("-").map(Number);
  const fromUtc = Date.UTC(fromYear, fromMonth - 1, fromDay);
  const toUtc = Date.UTC(toYear, toMonth - 1, toDay);
  return Math.round((toUtc - fromUtc) / (1000 * 60 * 60 * 24));
}

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

function formatDate(value?: string) {
  if (!value) return "—";
  return value.slice(0, 10);
}

function invoiceDueBucket(invoice: Invoice): string {
  if (invoiceLockState(invoice) === "draft") return "draft";
  const status = invoiceStatusKey(invoice);
  if (status && CLOSED_STATUSES.has(status)) return "paid";

  const dueDate = parseDateOnly(invoice.due_date);
  if (!dueDate) return "no_due";

  const today = todayDateString();
  if (status === "overdue" || dueDate < today) {
    return "overdue";
  }

  const diffDays = daysBetween(today, dueDate);
  if (diffDays <= 7) return "due_soon";
  return "upcoming";
}

function statusBadgeLabel(status: string): string {
  if (status === "sent") return "Issued";
  return status
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function dueBadge(invoice: Invoice) {
  const status = invoiceStatusKey(invoice);
  if (status === "paid") {
    return (
      <Badge className="bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
        Paid
      </Badge>
    );
  }
  if (status === "void") {
    return <Badge variant="outline">Void</Badge>;
  }
  if (status === "draft") {
    return <Badge variant="outline">Draft</Badge>;
  }
  if (status === "partially_paid") {
    const partial = (
      <Badge className="whitespace-nowrap bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200">
        Partially paid
      </Badge>
    );
    if (invoiceDueBucket(invoice) !== "overdue") return partial;
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        {partial}
        <Badge variant="destructive" className="whitespace-nowrap">
          Overdue
        </Badge>
      </span>
    );
  }
  if (status === "overdue") {
    return <Badge variant="destructive">Overdue</Badge>;
  }
  if (status === "sent" || status === "viewed" || status === "unpaid") {
    const bucket = invoiceDueBucket(invoice);
    if (bucket === "overdue") {
      return <Badge variant="destructive">Overdue</Badge>;
    }
    if (bucket === "due_soon") {
      return (
        <Badge className="bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Due soon
        </Badge>
      );
    }
    return <Badge variant="secondary">{statusBadgeLabel(status)}</Badge>;
  }

  const bucket = invoiceDueBucket(invoice);
  if (bucket === "overdue") {
    return <Badge variant="destructive">Overdue</Badge>;
  }
  if (bucket === "due_soon") {
    return (
      <Badge className="bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
        Due soon
      </Badge>
    );
  }
  if (bucket === "no_due") {
    return <Badge variant="outline">No due date</Badge>;
  }
  return <Badge variant="secondary">Upcoming</Badge>;
}

function invoiceToCollectionItem(invoice: Invoice): CollectionItem {
  return {
    id: invoice.id,
    title: invoiceDisplayNumber(invoice),
    description: invoice.customer_name,
    meta: money(Number(invoice.total || 0)),
  };
}

function InvoiceQuoteLink({
  invoice,
  canReadSales,
}: {
  invoice: Invoice;
  canReadSales: boolean;
}) {
  if (!invoice.quote_id) return null;
  const label = invoice.quote_number || "Quote";
  if (!canReadSales) {
    return (
      <Badge variant="outline" className="font-mono text-xs">
        {label}
      </Badge>
    );
  }
  return (
    <Link
      href={`/sales/quotes/${invoice.quote_id}/preview`}
      onClick={(e) => e.stopPropagation()}
      className="font-mono text-xs font-medium text-primary hover:underline"
    >
      {label}
    </Link>
  );
}

interface InvoiceActionHandlers {
  perms: InvoicePermissionFlags;
  sendingId: number | null;
  onView: (invoice: Invoice) => void;
  onEdit: (invoice: Invoice) => void;
  onSend: (invoice: Invoice) => void;
  onVoid: (invoice: Invoice) => void;
  onDelete: (invoice: Invoice) => void;
}

function InvoiceRowActions({
  invoice,
  handlers,
}: {
  invoice: Invoice;
  handlers: InvoiceActionHandlers;
}) {
  const actions = getInvoiceActionState(invoice, handlers.perms);
  const isSending = handlers.sendingId === invoice.id;
  const label = invoiceDisplayNumber(invoice);

  return (
    <div
      className="flex flex-nowrap items-center justify-end gap-1.5 whitespace-nowrap"
      onClick={(e) => e.stopPropagation()}
    >
      <Button
        variant="outline"
        size="icon-sm"
        className="shrink-0"
        onClick={() => handlers.onView(invoice)}
        aria-label={`View ${label}`}
        title="View invoice"
      >
        <Eye className="h-4 w-4" />
      </Button>
      {actions.canEdit && (
        <Button
          variant="outline"
          size="icon-sm"
          className="shrink-0"
          onClick={() => handlers.onEdit(invoice)}
          aria-label={`Edit ${label}`}
          title="Edit invoice"
        >
          <Pencil className="h-4 w-4" />
        </Button>
      )}
      {actions.canSend && (
        <Button
          variant="outline"
          size="icon-sm"
          className="shrink-0"
          disabled={isSending}
          onClick={() => handlers.onSend(invoice)}
          aria-label={`${actions.sendLabel} ${label}`}
          title={actions.sendLabel}
        >
          <Mail className="h-4 w-4 text-blue-600" />
        </Button>
      )}
      {actions.canVoid && (
        <span
          className="inline-flex shrink-0"
          title={actions.voidDisabledReason ?? "Void invoice"}
        >
          <Button
            variant="outline"
            size="icon-sm"
            className="shrink-0 text-destructive hover:text-destructive"
            disabled={actions.voidDisabled}
            onClick={() => handlers.onVoid(invoice)}
            aria-label={`Void ${label}`}
          >
            <Ban className="h-4 w-4" />
          </Button>
        </span>
      )}
      {actions.canDelete && (
        <Button
          variant="outline"
          size="icon-sm"
          className="shrink-0 text-red-600 hover:text-red-700"
          onClick={() => handlers.onDelete(invoice)}
          aria-label={`Delete ${label}`}
          title="Delete invoice"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      )}
      {actions.canViewPayments && (
        <Button variant="outline" size="icon-sm" className="shrink-0" asChild>
          <Link
            href={`/accounts/invoices/${invoice.id}#payments`}
            aria-label={`Payment history for ${label}`}
            title="Payment history"
          >
            <Wallet className="h-4 w-4" />
          </Link>
        </Button>
      )}
      {actions.canRecordPayment && (
        <Button variant="outline" size="icon-sm" className="shrink-0" asChild>
          <Link
            href={`/accounts/payments/new?invoice=${invoice.id}`}
            aria-label={`Record payment for ${label}`}
            title="Record payment"
          >
            <Banknote className="h-4 w-4 text-emerald-600" />
          </Link>
        </Button>
      )}
    </div>
  );
}

function buildInvoiceColumns(
  invoices: Invoice[],
  canReadSales: boolean,
  handlers: InvoiceActionHandlers,
): CollectionColumn[] {
  const byId = new Map(invoices.map((inv) => [inv.id, inv]));

  return [
    {
      id: "invoice_number",
      header: "Invoice #",
      headerClassName: "w-[136px] min-w-[124px] whitespace-nowrap",
      className: "w-[136px] min-w-[124px] whitespace-nowrap align-middle",
      sortValue: (item) => {
        const inv = byId.get(Number(item.id));
        return inv ? invoiceDisplayNumber(inv) : "";
      },
      cell: (item) => {
        const inv = byId.get(Number(item.id));
        return (
          <span className="whitespace-nowrap font-mono text-sm font-medium">
            {inv ? invoiceDisplayNumber(inv) : "—"}
          </span>
        );
      },
    },
    {
      id: "customer_name",
      header: "Customer",
      headerClassName: "min-w-[160px] whitespace-nowrap",
      className: "min-w-[160px] align-middle",
      sortValue: (item) => byId.get(Number(item.id))?.customer_name ?? "",
      cell: (item) => {
        const name = byId.get(Number(item.id))?.customer_name;
        if (!name) return "—";
        return (
          <span className="block max-w-[420px] truncate" title={name}>
            {name}
          </span>
        );
      },
    },
    {
      id: "quote",
      header: "Quote",
      headerClassName: "w-[96px] whitespace-nowrap",
      className: "w-[96px] whitespace-nowrap align-middle",
      sortValue: (item) => {
        const inv = byId.get(Number(item.id));
        return inv?.quote_number ?? (inv?.quote_id ? String(inv.quote_id) : "");
      },
      cell: (item) => {
        const inv = byId.get(Number(item.id));
        if (!inv?.quote_id) return "—";
        return <InvoiceQuoteLink invoice={inv} canReadSales={canReadSales} />;
      },
    },
    {
      id: "status",
      header: "Status",
      headerClassName: "w-[220px] whitespace-nowrap",
      className: "w-[220px] whitespace-nowrap align-middle",
      sortValue: (item) => {
        const inv = byId.get(Number(item.id));
        return inv ? (invoiceStatusKey(inv) ?? "") : "";
      },
      cell: (item) => {
        const inv = byId.get(Number(item.id));
        if (!inv) return "—";
        return (
          <div className="flex flex-nowrap items-center gap-1.5 whitespace-nowrap">
            {dueBadge(inv)}
            <InvoiceEmailBadge invoice={inv} />
          </div>
        );
      },
    },
    {
      id: "due_date",
      header: "Due date",
      headerClassName: "w-[116px] whitespace-nowrap",
      className: "w-[116px] whitespace-nowrap align-middle tabular-nums",
      sortValue: (item) => {
        const date = byId.get(Number(item.id))?.due_date;
        return date ? new Date(date) : "";
      },
      cell: (item) => formatDate(byId.get(Number(item.id))?.due_date),
    },
    {
      id: "total",
      header: "Total",
      headerClassName: "w-[148px] whitespace-nowrap text-right",
      className: "w-[148px] whitespace-nowrap align-middle text-right tabular-nums",
      sortValue: (item) => Number(byId.get(Number(item.id))?.total || 0),
      cell: (item) => {
        const inv = byId.get(Number(item.id));
        if (!inv) return "—";
        const voided = invoiceStatusKey(inv) === "void";
        return (
          <span
            className={cn(
              "whitespace-nowrap tabular-nums",
              voided && "text-muted-foreground line-through",
            )}
          >
            {money(Number(inv.total || 0))}
          </span>
        );
      },
    },
    {
      id: "actions",
      header: "",
      className: "w-[212px] min-w-[212px] whitespace-nowrap align-middle text-right",
      headerClassName: "w-[212px] min-w-[212px] whitespace-nowrap text-right",
      sortable: false,
      cell: (item) => {
        const inv = byId.get(Number(item.id));
        if (!inv) return null;
        return <InvoiceRowActions invoice={inv} handlers={handlers} />;
      },
    },
  ];
}

function InvoiceCard({
  invoice,
  canReadSales,
  handlers,
}: {
  invoice: Invoice;
  canReadSales: boolean;
  handlers: InvoiceActionHandlers;
}) {
  return (
    <Card
      className="cursor-pointer transition-shadow hover:shadow-md"
      onClick={() => handlers.onView(invoice)}
    >
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle
              className="truncate font-mono text-base"
              title={invoiceDisplayNumber(invoice)}
            >
              {invoiceDisplayNumber(invoice)}
            </CardTitle>
            <p
              className="mt-1 truncate text-sm text-muted-foreground"
              title={invoice.customer_name}
            >
              {invoice.customer_name}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            {dueBadge(invoice)}
            <InvoiceEmailBadge invoice={invoice} />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="flex justify-between gap-2">
          <span className="text-muted-foreground">Total</span>
          <span
            className={cn(
              "whitespace-nowrap font-semibold tabular-nums",
              invoiceStatusKey(invoice) === "void" && "text-muted-foreground line-through",
            )}
          >
            {money(Number(invoice.total || 0))}
          </span>
        </div>
        {invoice.quote_id ? (
          <div className="flex justify-between gap-2 text-muted-foreground">
            <span>Quote</span>
            <InvoiceQuoteLink invoice={invoice} canReadSales={canReadSales} />
          </div>
        ) : null}
        <div className="flex justify-between gap-2 text-muted-foreground">
          <span className="whitespace-nowrap">Due date</span>
          <span className="whitespace-nowrap tabular-nums">
            {formatDate(invoice.due_date)}
          </span>
        </div>
        <div className="overflow-x-auto pt-1">
          <InvoiceRowActions invoice={invoice} handlers={handlers} />
        </div>
      </CardContent>
    </Card>
  );
}

export default function AccountsInvoicesPage() {
  const router = useRouter();
  const { setTitle } = usePageTitle();
  const can = usePermission();
  const canCreate = can("invoices.create");
  const canUpdate = can("invoices.update");
  const canDelete = can("invoices.delete");
  const canVoid = can("invoices.void");
  const canReadPayments = can("payments.read");
  const canCreatePayments = can("payments.create");
  const canReadSales = can("sales.read");
  const [viewMode, setViewMode] = useCollectionViewMode(
    "accounts_invoices_view_mode",
    "list",
  );
  const collectionFilters = useCollectionPageFilters(
    "invoices",
    getCollectionFilterDefinitions("invoices"),
  );
  const {
    items: invoices,
    total,
    loading,
    error,
    reload: fetchInvoices,
  } = useCollectionData(
    invoicesApi.getAll,
    collectionFilters.apiParamsKey,
    collectionFilters.apiParams,
    { limit: LIST_LIMIT, resource: "/api/invoices" },
  );
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [sendingId, setSendingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  useEffect(() => {
    setTitle("Invoices");
    return () => setTitle(null);
  }, [setTitle]);

  useEffect(() => {
    void collectionFilters.loadOptions("payment_terms");
    // Load filter dropdown options once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setSelectedIds([]);
  }, [collectionFilters.apiParamsKey]);

  const collectionItems = useMemo(
    () => invoices.map(invoiceToCollectionItem),
    [invoices],
  );

  const invoiceById = useMemo(
    () => new Map(invoices.map((inv) => [inv.id, inv])),
    [invoices],
  );

  const openView = (invoice: Invoice) => {
    router.push(`/accounts/invoices/${invoice.id}`);
  };

  const openEdit = (invoice: Invoice) => {
    router.push(`/invoices/${invoice.id}/edit`);
  };

  const openDelete = (invoice: Invoice) => {
    setSelected(invoice);
    setActionError(null);
    setDeleteOpen(true);
  };

  const openVoid = (invoice: Invoice) => {
    setSelected(invoice);
    setActionError(null);
    setVoidOpen(true);
  };

  const onSend = async (invoice: Invoice) => {
    if (sendingId !== null) return;
    setSendingId(invoice.id);
    setActionError(null);
    setActionMessage(null);
    try {
      const result = await invoicesApi.send(invoice.id);
      setActionMessage(`Invoice emailed to ${result.sent_to}`);
      void mutateResource("/api/invoices");
      await fetchInvoices();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to send invoice");
    } finally {
      setSendingId(null);
    }
  };

  const actionHandlers: InvoiceActionHandlers = useMemo(
    () => ({
      perms: {
        canRead: true,
        canUpdate,
        canDelete,
        canVoid,
        canReadPayments,
        canCreatePayments,
      },
      sendingId,
      onView: openView,
      onEdit: openEdit,
      onSend,
      onVoid: openVoid,
      onDelete: openDelete,
    }),
    // openView/openEdit/onSend/openVoid/openDelete only depend on router, state setters, and fetchInvoices
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canUpdate, canDelete, canVoid, canReadPayments, canCreatePayments, sendingId],
  );

  const invoiceTableColumns = useMemo(
    () => buildInvoiceColumns(invoices, canReadSales, actionHandlers),
    [invoices, canReadSales, actionHandlers],
  );

  const listDescription = loading
    ? "Loading…"
    : `${total} invoice${total === 1 ? "" : "s"}${
        collectionFilters.isFiltering ? " (filtered)" : ""
      }`;

  const renderInvoices = (mode: CollectionViewMode) => {
    if (mode === "list") {
      return (
        <CollectionView
          className="overflow-x-auto"
          loading={loading}
          items={collectionItems}
          columns={invoiceTableColumns}
          primaryColumnId="invoice_number"
          selectable
          selectedIds={selectedIds}
          onSelectedIdsChange={(ids) =>
            setSelectedIds(ids.map((id) => Number(id)))
          }
          onRowClick={(item) => {
            const inv = invoiceById.get(Number(item.id));
            if (inv) openView(inv);
          }}
          emptyTitle="No invoices yet"
          emptyDescription="Create an invoice, convert a quote, or sync from Zoho Books."
          emptyMessage="No invoices found."
          loadingMessage="Loading invoices…"
        />
      );
    }

    if (mode === "kanban") {
      return (
        <CollectionKanbanView
          loading={loading}
          items={collectionItems}
          columns={KANBAN_COLUMNS}
          groupBy={(item) => {
            const inv = invoiceById.get(Number(item.id));
            return inv ? invoiceDueBucket(inv) : "no_due";
          }}
          getColumnSubtext={(_columnId, columnItems) => {
            const count = columnItems.length;
            return `${count} invoice${count !== 1 ? "s" : ""}`;
          }}
          renderCard={(item) => {
            const inv = invoiceById.get(Number(item.id));
            if (!inv) return null;
            return (
              <Card
                className="cursor-pointer border border-border bg-card shadow-none transition-shadow hover:shadow-md"
                onClick={() => openView(inv)}
              >
                <CardContent className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <h4
                      className="min-w-0 truncate font-mono text-sm font-semibold"
                      title={invoiceDisplayNumber(inv)}
                    >
                      {invoiceDisplayNumber(inv)}
                    </h4>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {dueBadge(inv)}
                      <InvoiceEmailBadge invoice={inv} />
                    </div>
                  </div>
                  <p
                    className="mt-1 truncate text-xs text-muted-foreground"
                    title={inv.customer_name}
                  >
                    {inv.customer_name}
                  </p>
                  {inv.quote_id ? (
                    <div className="mt-1">
                      <InvoiceQuoteLink invoice={inv} canReadSales={canReadSales} />
                    </div>
                  ) : null}
                  <p
                    className={cn(
                      "mt-2 whitespace-nowrap text-sm font-medium tabular-nums",
                      invoiceStatusKey(inv) === "void" &&
                        "text-muted-foreground line-through",
                    )}
                  >
                    {money(Number(inv.total || 0))}
                  </p>
                </CardContent>
              </Card>
            );
          }}
          emptyMessage="No invoices found."
          loadingMessage="Loading invoices…"
        />
      );
    }

    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {invoices.map((invoice) => (
          <InvoiceCard
            key={invoice.id}
            invoice={invoice}
            canReadSales={canReadSales}
            handlers={actionHandlers}
          />
        ))}
      </div>
    );
  };

  const showEmpty = !loading && !error && invoices.length === 0;

  const paymentTermsDef = collectionFilters.definitions.find(
    (d) => d.id === "payment_terms",
  );
  const paymentTermsOptions = paymentTermsDef
    ? collectionFilters.getOptions(paymentTermsDef)
    : [];

  return (
    <PageShell fill className="bg-background text-foreground">
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Invoices</h1>
          <p className="mt-1 text-muted-foreground">{listDescription}</p>
        </div>

        <CollectionPageToolbar
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          newAction={
            canCreate
              ? {
                  label: "New Invoice",
                  href: "/invoices/new",
                  ariaLabel: "Create new invoice",
                }
              : undefined
          }
          className="w-full lg:w-auto"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fetchInvoices()}
            disabled={loading}
            aria-label="Refresh invoices"
          >
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </CollectionPageToolbar>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search invoices"
            className="pl-8"
            value={collectionFilters.search}
            placeholder="Search invoice # or customer..."
            onChange={(e) => collectionFilters.setSearch(e.target.value)}
          />
        </div>
        <Select
          value={collectionFilters.facets.status?.[0] ?? "all"}
          onValueChange={(v) =>
            collectionFilters.setFacetValues("status", v === "all" ? [] : [v])
          }
        >
          <SelectTrigger className="w-[140px]" aria-label="Filter by status">
            <SelectValue placeholder="All status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All status</SelectItem>
            {STATUS_FILTER_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={collectionFilters.facets.payment_terms?.[0] ?? "all"}
          onValueChange={(v) =>
            collectionFilters.setFacetValues(
              "payment_terms",
              v === "all" ? [] : [v],
            )
          }
        >
          <SelectTrigger className="w-[155px]" aria-label="Filter by payment terms">
            <SelectValue placeholder="All terms" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All terms</SelectItem>
            {paymentTermsOptions.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          type="date"
          aria-label="Due date from"
          className="w-[148px]"
          value={collectionFilters.dates.due_date?.from ?? ""}
          onChange={(e) =>
            collectionFilters.setDateRange("due_date", {
              from: e.target.value || undefined,
              to: collectionFilters.dates.due_date?.to,
            })
          }
        />
        <span className="text-xs text-muted-foreground">to</span>
        <Input
          type="date"
          aria-label="Due date to"
          className="w-[148px]"
          value={collectionFilters.dates.due_date?.to ?? ""}
          onChange={(e) =>
            collectionFilters.setDateRange("due_date", {
              from: collectionFilters.dates.due_date?.from,
              to: e.target.value || undefined,
            })
          }
        />
        {collectionFilters.isFiltering && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={collectionFilters.clearFilters}
          >
            <X className="mr-1 h-4 w-4" />
            Clear
          </Button>
        )}
      </div>

      {actionError && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {actionError}
        </div>
      )}

      {actionMessage && (
        <div
          role="status"
          className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          {actionMessage}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      {!error && (
        <div
          className={cn(
            "min-h-0 w-full max-w-full min-w-0",
            viewMode === "kanban" && "flex flex-1 flex-col",
          )}
        >
          {renderInvoices(viewMode)}
        </div>
      )}

      {showEmpty && viewMode !== "list" && canCreate && (
        <div className="mt-8 text-center text-muted-foreground">
          <p>No invoices yet.</p>
          <Button
            className="mt-4"
            variant="outline"
            onClick={() => router.push("/invoices/new")}
          >
            Create your first invoice
          </Button>
        </div>
      )}

      <InvoiceDeleteDialog
        invoice={selected}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDeleted={async (deletedInvoice) => {
          setSelected(null);
          setActionMessage(`Deleted ${invoiceDisplayNumber(deletedInvoice)}`);
          void mutateResource("/api/invoices");
          await fetchInvoices();
        }}
        onError={(message) => setActionError(message)}
      />

      <InvoiceVoidDialog
        invoice={selected}
        open={voidOpen}
        onOpenChange={setVoidOpen}
        checkPaymentsOnOpen={canReadPayments}
        onVoided={async (updated) => {
          setSelected(null);
          setActionMessage(`Voided ${invoiceDisplayNumber(updated)}`);
          void mutateResource("/api/invoices");
          await fetchInvoices();
        }}
      />
    </PageShell>
  );
}
