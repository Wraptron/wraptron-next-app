"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  dealsApi,
  getApiErrorMessage,
  salesStagesApi,
  type Deal,
  type DealProjectSummary,
  type SalesStage,
} from "@/lib/api";
import { usePageTitle } from "@/contexts/page-title-context";
import { useCurrency } from "@/contexts/currency-context";
import {
  CollectionView,
  type CollectionColumn,
  type CollectionItem,
} from "@/components/collection-view";
import {
  CollectionKanbanView,
  KanbanDragHandle,
  type CollectionKanbanColumn,
} from "@/components/collection-kanban-view";
import {
  CollectionPageToolbar,
  useCollectionViewMode,
  type CollectionViewMode,
} from "@/components/collection-page-toolbar";
import { CollectionFilterControls } from "@/components/collection-filters";
import { useCollectionPageFilters } from "@/components/collection-page-filters";
import { useCollectionData } from "@/hooks/use-collection-data";
import { mutateResource } from "@/lib/swr";
import {
  getCollectionFilterDefinitions,
  withFilterOptions,
} from "@/lib/collection-filter-definitions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DealFormSheet } from "@/components/deal-form-sheet";
import { DealImportSheet } from "@/components/deal-import-sheet";
import { LostReasonDialog } from "@/components/lost-reason-dialog";
import { WonProjectBanner } from "@/components/won-project-banner";
import { WonScopeDialog } from "@/components/won-scope-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  isLostDealStage,
  isLostDealState,
  needsScopeForWonTransition,
} from "@/lib/deal-stage";
import { RefreshCw, Edit, Trash2, FileDown, AlertCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageShell } from "@/components/page-shell";
import {
  dealStageBadgeClass,
  dealStatusBadgeClass,
} from "@/lib/status-colors";

const telHref = (phone: string) =>
  `tel:${phone.replace(/[^\d+]/g, "") || phone.trim()}`;

function dealDisplayTitle(deal: Deal) {
  return deal.title || deal.client_name || deal.client_company_name || "Deal";
}

function formatDealValue(
  deal: Deal,
  formatCurrency: (value?: number, currencyOverride?: string) => string,
): string {
  return deal.value != null ? formatCurrency(deal.value, deal.currency) : "—";
}

function dealToCollectionItem(
  deal: Deal,
  formatCurrency: (value?: number, currencyOverride?: string) => string,
): CollectionItem {
  return {
    id: deal.id,
    title: dealDisplayTitle(deal),
    description: deal.contact_name || "No contact",
    meta: formatDealValue(deal, formatCurrency),
    actions: deal.status ? (
      <Badge className={cn(dealStatusBadgeClass(deal.status), "text-[10px] px-1 py-0")}>
        {deal.status}
      </Badge>
    ) : undefined,
  };
}

function buildDealTableColumns(
  deals: Deal[],
  formatCurrency: (value?: number, currencyOverride?: string) => string,
): CollectionColumn[] {
  const byId = new Map(deals.map((d) => [d.id, d]));

  return [
    {
      id: "name",
      header: "Deal name",
      headerClassName: "w-[300px]",
      sortValue: (item) => {
        const deal = byId.get(Number(item.id));
        return deal ? dealDisplayTitle(deal) : "";
      },
      cell: (item) =>
        byId.get(Number(item.id))
          ? dealDisplayTitle(byId.get(Number(item.id))!)
          : "—",
    },
    {
      id: "contact",
      header: "Contact",
      sortValue: (item) => byId.get(Number(item.id))?.contact_name ?? "",
      cell: (item) => byId.get(Number(item.id))?.contact_name || "—",
    },
    {
      id: "value",
      header: "Value",
      headerClassName: "text-right",
      className: "text-right tabular-nums font-medium",
      sortValue: (item) => byId.get(Number(item.id))?.value ?? 0,
      cell: (item) => {
        const deal = byId.get(Number(item.id));
        return deal ? formatDealValue(deal, formatCurrency) : "—";
      },
    },
    {
      id: "phone",
      header: "Phone",
      sortValue: (item) => byId.get(Number(item.id))?.contact_phone ?? "",
      cell: (item) => {
        const phone = byId.get(Number(item.id))?.contact_phone;
        if (!phone) return "—";
        return (
          <a
            href={telHref(phone)}
            className="hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {phone}
          </a>
        );
      },
    },
    {
      id: "stage",
      header: "Stage",
      sortValue: (item) => byId.get(Number(item.id))?.stage ?? "",
      cell: (item) => {
        const deal = byId.get(Number(item.id));
        if (!deal?.stage) return "—";
        return <Badge className={dealStageBadgeClass(deal.stage)}>{deal.stage}</Badge>;
      },
    },
    {
      id: "status",
      header: "Status",
      sortValue: (item) => byId.get(Number(item.id))?.status ?? "",
      cell: (item) => {
        const deal = byId.get(Number(item.id));
        if (!deal?.status) return "—";
        return <Badge className={dealStatusBadgeClass(deal.status)}>{deal.status}</Badge>;
      },
    },
    {
      id: "probability",
      header: "Probability",
      sortValue: (item) => byId.get(Number(item.id))?.probability ?? 0,
      cell: (item) => {
        const deal = byId.get(Number(item.id));
        return deal ? `${deal.probability ?? 0}%` : "—";
      },
    },
  ];
}

const sentenceCase = (s: string) =>
  s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s;

function DealMetaRow({
  label,
  children,
  title,
  valueClassName,
}: {
  label: string;
  children: React.ReactNode;
  title?: string;
  valueClassName?: string;
}) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span
        className={cn(
          "min-w-0 truncate text-right [&>a]:block [&>a]:truncate",
          valueClassName,
        )}
        title={title}
      >
        {children}
      </span>
    </div>
  );
}

const DealCard = ({
  deal,
  formatCurrency,
  onEdit,
  onDelete,
  onCardClick,
}: {
  deal: Deal;
  formatCurrency: (value?: number, currencyOverride?: string) => string;
  onEdit?: () => void;
  onDelete?: () => void;
  onCardClick?: () => void;
}) => {
  const title =
    deal.title || deal.client_name || deal.client_company_name || "Deal";
  const customerLabel = [deal.client_company_name, deal.client_name]
    .filter(Boolean)
    .join(" · ");
  const valueLabel = formatDealValue(deal, formatCurrency);

  return (
    <Card
      className="h-full min-w-0 cursor-pointer gap-4 overflow-hidden py-4 transition-shadow hover:shadow-md"
      onClick={onCardClick}
    >
      <CardHeader className="min-w-0 gap-3 px-4">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <CardTitle
              className="line-clamp-2 break-words text-base leading-snug"
              title={title}
            >
              {title}
            </CardTitle>
            {deal.company_id && customerLabel && (
              <p
                className="mt-1 truncate text-sm text-muted-foreground"
                title={`Customer: ${customerLabel}`}
              >
                Customer: {customerLabel}
              </p>
            )}
          </div>
          <div className="flex shrink-0 gap-0.5">
            {onEdit && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onEdit();
                }}
              >
                <Edit className="h-4 w-4" />
              </Button>
            )}
            {onDelete && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-destructive"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onDelete();
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap gap-1.5">
          <Badge
            className={cn(
              dealStageBadgeClass(deal.stage),
              "max-w-full whitespace-normal break-words text-left leading-tight",
            )}
          >
            {deal.stage || "No stage"}
          </Badge>
          <Badge
            className={cn(
              dealStatusBadgeClass(deal.status),
              "max-w-full",
            )}
          >
            {deal.status || "No status"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="min-w-0 px-4">
        <div className="min-w-0 space-y-2 text-sm">
          <DealMetaRow
            label="Value:"
            title={valueLabel}
            valueClassName="font-medium tabular-nums"
          >
            {valueLabel}
          </DealMetaRow>
          <DealMetaRow label="Contact:" title={deal.contact_name || "N/A"}>
            {deal.contact_name || "N/A"}
          </DealMetaRow>
          <DealMetaRow label="Phone:" title={deal.contact_phone || "N/A"}>
            {deal.contact_phone ? (
              <a
                href={telHref(deal.contact_phone)}
                className="hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                {deal.contact_phone}
              </a>
            ) : (
              "N/A"
            )}
          </DealMetaRow>
          <DealMetaRow label="Probability:">
            {deal.probability ?? 0}%
          </DealMetaRow>
          {deal.lost_reason ? (
            <DealMetaRow label="Lost reason:" title={deal.lost_reason}>
              <span className="text-destructive/90">{deal.lost_reason}</span>
            </DealMetaRow>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
};

const DealKanbanCard = ({
  deal,
  formatCurrency,
  onEdit,
  onDelete,
  onCardClick,
}: {
  deal: Deal;
  formatCurrency: (value?: number, currencyOverride?: string) => string;
  onEdit?: () => void;
  onDelete?: () => void;
  onCardClick?: () => void;
}) => {
  const title =
    deal.title || deal.client_name || deal.client_company_name || "Deal";
  const customerLabel = [deal.client_company_name, deal.client_name]
    .filter(Boolean)
    .join(" · ");
  const valueLabel = formatDealValue(deal, formatCurrency);

  return (
    <Card
      className="min-w-0 cursor-pointer gap-0 overflow-hidden border border-border bg-card py-0 shadow-none"
      onClick={onCardClick}
    >
      <CardContent className="min-w-0 p-3">
        <div className="mb-2 flex min-w-0 items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-start gap-1">
            <KanbanDragHandle label="Drag deal" />
            <div className="min-w-0 flex-1">
            <h4 className="line-clamp-2 break-words text-sm font-semibold" title={title}>
              {title}
            </h4>
            {deal.company_id && customerLabel && (
              <p
                className="mt-0.5 truncate text-xs text-muted-foreground"
                title={`Customer: ${customerLabel}`}
              >
                Customer: {customerLabel}
              </p>
            )}
            </div>
          </div>
          <div className="ml-1 flex shrink-0 gap-1">
            {onEdit && (
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onEdit();
                }}
                className="h-6 w-6 p-0"
              >
                <Edit className="h-3 w-3" />
              </Button>
            )}
            {onDelete && (
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onDelete();
                }}
                className="h-6 w-6 p-0"
              >
                <Trash2 className="h-3 w-3 text-destructive" />
              </Button>
            )}
          </div>
        </div>
        <div className="mb-2 flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
          {deal.status && (
            <Badge
              className={cn(
                dealStatusBadgeClass(deal.status),
                "max-w-full px-1 py-0 text-[10px]",
              )}
            >
              {deal.status}
            </Badge>
          )}
          <span
            className="min-w-0 truncate text-xs font-medium tabular-nums"
            title={valueLabel}
          >
            {valueLabel}
          </span>
        </div>
        <div className="min-w-0 text-xs text-muted-foreground">
          <div className="truncate" title={deal.contact_name || "No contact"}>
            {deal.contact_name || "No contact"}
          </div>
          {deal.contact_phone && (
            <div className="mt-0.5 truncate" title={deal.contact_phone}>
              <a
                href={telHref(deal.contact_phone)}
                className="hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                {deal.contact_phone}
              </a>
            </div>
          )}
          <div className="mt-1">{deal.probability ?? 0}% probability</div>
          {deal.lost_reason ? (
            <div
              className="mt-1 truncate text-destructive/90"
              title={deal.lost_reason}
            >
              Lost: {deal.lost_reason}
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
};

export default function DealsPage() {
  const router = useRouter();
  const { setTitle } = usePageTitle();
  const { formatCurrency } = useCurrency();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [importSheetOpen, setImportSheetOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<Deal | undefined>();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [dealToDelete, setDealToDelete] = useState<Deal | null>(null);
  const [stages, setStages] = useState<SalesStage[]>([]);
  const [selectedDeals, setSelectedDeals] = useState<number[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [pendingLostMove, setPendingLostMove] = useState<{
    deal: Deal;
    newStage: string;
  } | null>(null);
  const [lostMoveSubmitting, setLostMoveSubmitting] = useState(false);
  const [lostMoveError, setLostMoveError] = useState<string | null>(null);
  const [pendingWonMove, setPendingWonMove] = useState<{
    deal: Deal;
    newStage: string;
  } | null>(null);
  const [wonMoveSubmitting, setWonMoveSubmitting] = useState(false);
  const [wonMoveError, setWonMoveError] = useState<string | null>(null);
  const [wonProjectBanner, setWonProjectBanner] =
    useState<DealProjectSummary | null>(null);
  const [moveErrorBanner, setMoveErrorBanner] = useState<string | null>(null);
  const inFlightDealIdsRef = useRef<Set<number>>(new Set());

  const defaultStageNames = [
    "new lead",
    "qualified",
    "requirement gathered",
    "solution proposed",
    "negotiation/objection handling",
    "proposal accepted",
    "project implementation",
    "maintenance - project delivered",
  ];

  /** Pipeline order from Settings → Sales stages (API returns sort_order; we sort defensively). */
  const stagesSorted = useMemo(() => {
    return [...stages].sort((a, b) => {
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return a.id - b.id;
    });
  }, [stages]);

  const stageNames =
    stagesSorted.length > 0
      ? stagesSorted.map((s) => s.name.toLowerCase())
      : defaultStageNames;

  const [viewMode, setViewMode] = useCollectionViewMode(
    "deals_view_mode",
    "card",
  );

  const stageOptions = useMemo(
    () =>
      stagesSorted.length > 0
        ? stagesSorted.map((s) => ({
            value: s.name.toLowerCase(),
            label: s.name,
          }))
        : stageNames.map((key) => ({
            value: key,
            label: sentenceCase(key),
          })),
    [stagesSorted, stageNames],
  );

  const filterDefinitions = useMemo(
    () =>
      withFilterOptions(getCollectionFilterDefinitions("deals"), {
        stage: stageOptions,
      }),
    [stageOptions],
  );

  const {
    search,
    setSearch,
    facets,
    setFacetValues,
    numbers,
    setNumberRange,
    dates,
    setDateRange,
    filterState,
    applyFilterState,
    clearFilters,
    apiParams,
    apiParamsKey,
    isFiltering,
    getOptions,
    loadOptions,
    definitions,
  } = useCollectionPageFilters("deals", filterDefinitions);

  const {
    items: deals,
    total,
    loading,
    error,
    reload: fetchDeals,
    setItems: setDeals,
  } = useCollectionData(dealsApi.getAll, apiParamsKey, apiParams, {
    limit: 2000,
    resource: "/api/deals",
  });

  const toggleDealSelection = (dealId: number) => {
    setSelectedDeals((prev) =>
      prev.includes(dealId)
        ? prev.filter((id) => id !== dealId)
        : [...prev, dealId],
    );
  };

  const handleBulkDelete = async () => {
    setIsBulkDeleting(true);
    try {
      await Promise.all(selectedDeals.map((id) => dealsApi.delete(id)));
      setDeals((prev) => prev.filter((d) => !selectedDeals.includes(d.id)));
      setSelectedDeals([]);
      setBulkDeleteOpen(false);
      void mutateResource("/api/deals");
    } catch (err) {
      console.error("Failed to delete deals:", err);
      fetchDeals();
      alert("Failed to delete some deals. Please try again.");
    } finally {
      setIsBulkDeleting(false);
    }
  };

  useEffect(() => {
    salesStagesApi
      .getAll()
      .then((res) => setStages(res.data ?? []))
      .catch(() => setStages([]));
  }, []);

  useEffect(() => {
    setTitle("Deals");
    return () => setTitle(null);
  }, [setTitle]);

  const getStageSubtext = (stageDeals: Deal[]) => {
    const count = stageDeals.length;
    const total = stageDeals.reduce((sum, d) => sum + (d.value ?? 0), 0);
    const currency = stageDeals[0]?.currency ?? "USD";
    const valueStr = formatCurrency(total, currency);
    return `${count} deal${count !== 1 ? "s" : ""} · ${valueStr}`;
  };

  const collectionItems = useMemo(
    () => deals.map((deal) => dealToCollectionItem(deal, formatCurrency)),
    [deals, formatCurrency],
  );

  const dealById = useMemo(() => new Map(deals.map((d) => [d.id, d])), [deals]);

  const dealTableColumns = useMemo(
    () => buildDealTableColumns(deals, formatCurrency),
    [deals, formatCurrency],
  );

  const dealKanbanColumns = useMemo((): CollectionKanbanColumn[] => {
    const cols =
      stagesSorted.length > 0
        ? stagesSorted.map((s) => ({
            id: s.name.toLowerCase(),
            label: s.name,
          }))
        : stageNames.map((key) => ({
            id: key,
            label: sentenceCase(key),
          }));
    return [...cols, { id: "other", label: "Other" }];
  }, [stagesSorted, stageNames]);

  const dealKanbanColumnIds = useMemo(
    () => new Set(dealKanbanColumns.map((c) => c.id)),
    [dealKanbanColumns],
  );

  const handleCreateNew = () => {
    setEditingDeal(undefined);
    setSheetOpen(true);
  };

  const handleEdit = (deal: Deal) => {
    setEditingDeal(deal);
    setSheetOpen(true);
  };

  const handleDelete = (deal: Deal) => {
    setDealToDelete(deal);
    setDeleteDialogOpen(true);
  };

  const handleDealKanbanMove = async (
    item: CollectionItem,
    toColumnId: string,
  ) => {
    const deal = dealById.get(Number(item.id));
    if (!deal) return;
    if (toColumnId === "other") return;
    if (inFlightDealIdsRef.current.has(deal.id)) return;

    const stageMatch = stagesSorted.find(
      (s) => s.name.toLowerCase() === toColumnId.toLowerCase(),
    );
    const newStage = stageMatch?.name ?? toColumnId;
    if (newStage.toLowerCase() === deal.stage?.toLowerCase()) return;

    setMoveErrorBanner(null);

    const wasLost = isLostDealState(deal.stage, deal.status);
    if (!wasLost && isLostDealStage(newStage)) {
      setLostMoveError(null);
      setPendingLostMove({ deal, newStage });
      return;
    }

    if (
      needsScopeForWonTransition({
        previousStage: deal.stage,
        previousStatus: deal.status,
        nextStage: newStage,
        scopeOfWork: deal.scope_of_work,
        projectId: deal.project_id,
      })
    ) {
      setWonMoveError(null);
      setPendingWonMove({ deal, newStage });
      return;
    }

    const oldStage = deal.stage;
    inFlightDealIdsRef.current.add(deal.id);
    setDeals((prev) =>
      prev.map((d) => (d.id === deal.id ? { ...d, stage: newStage } : d)),
    );

    try {
      const updated = await dealsApi.update(Number(deal.id), {
        stage: newStage,
      });
      void mutateResource("/api/deals");
      setDeals((prev) =>
        prev.map((d) => (d.id === deal.id ? { ...d, ...updated } : d)),
      );
      if (updated.project) {
        setWonProjectBanner(updated.project);
      }
    } catch (err) {
      setDeals((prev) =>
        prev.map((d) => (d.id === deal.id ? { ...d, stage: oldStage } : d)),
      );
      setMoveErrorBanner(
        getApiErrorMessage(err, "Failed to update deal stage."),
      );
      console.error("Failed to update deal stage", err);
    } finally {
      inFlightDealIdsRef.current.delete(deal.id);
    }
  };

  const handleCancelWonMove = () => {
    setPendingWonMove(null);
    setWonMoveError(null);
    // Force Kanban board to re-sync from unchanged deal stages so the card returns to its original column.
    setDeals((prev) => [...prev]);
  };

  const handleConfirmWonMove = async (selectedScope: string[]) => {
    if (!pendingWonMove || wonMoveSubmitting) return;
    const { deal, newStage } = pendingWonMove;
    if (inFlightDealIdsRef.current.has(deal.id)) return;
    inFlightDealIdsRef.current.add(deal.id);
    setWonMoveSubmitting(true);
    setWonMoveError(null);
    setMoveErrorBanner(null);
    try {
      const updated = await dealsApi.update(Number(deal.id), {
        stage: newStage,
        scope_of_work: selectedScope,
      });
      void mutateResource("/api/deals");
      setDeals((prev) =>
        prev.map((d) => (d.id === deal.id ? { ...d, ...updated } : d)),
      );
      if (updated.project) {
        setWonProjectBanner(updated.project);
      }
      setPendingWonMove(null);
    } catch (err) {
      const message = getApiErrorMessage(err, "Failed to mark deal as won.");
      setWonMoveError(message);
      setDeals((prev) => [...prev]);
    } finally {
      inFlightDealIdsRef.current.delete(deal.id);
      setWonMoveSubmitting(false);
    }
  };

  const handleCancelLostMove = () => {
    setPendingLostMove(null);
    setLostMoveError(null);
    // Force Kanban board to re-sync from unchanged deal stages so the card returns to its original column.
    setDeals((prev) => [...prev]);
  };

  const handleConfirmLostMove = async (trimmedReason: string) => {
    if (!pendingLostMove) return;
    const { deal, newStage } = pendingLostMove;
    setLostMoveSubmitting(true);
    setLostMoveError(null);
    try {
      const updated = await dealsApi.update(Number(deal.id), {
        stage: newStage,
        lost_reason: trimmedReason,
      });
      void mutateResource("/api/deals");
      setDeals((prev) =>
        prev.map((d) => (d.id === deal.id ? { ...d, ...updated } : d)),
      );
      setPendingLostMove(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to mark deal as lost.";
      setLostMoveError(message);
      setDeals((prev) => [...prev]);
    } finally {
      setLostMoveSubmitting(false);
    }
  };

  const renderDeals = (mode: CollectionViewMode) => {
    if (mode === "list") {
      return (
        <CollectionView
          loading={loading}
          items={collectionItems}
          columns={dealTableColumns}
          primaryColumnId="name"
          selectable
          selectedIds={selectedDeals}
          onSelectedIdsChange={(ids) =>
            setSelectedDeals(ids.map((id) => Number(id)))
          }
          getRowHref={(item) => `/sales/deals/${item.id}`}
          onRowClick={(item) => router.push(`/sales/deals/${item.id}`)}
          emptyMessage="No deals found."
          hasActiveFilters={isFiltering}
          filteredEmptyMessage="No deals match your filters."
          loadingMessage="Loading deals…"
        />
      );
    }

    if (mode === "kanban") {
      return (
        <CollectionKanbanView
          loading={loading}
          items={collectionItems}
          columns={dealKanbanColumns}
          groupBy={(item) => {
            const deal = dealById.get(Number(item.id));
            const stage = deal?.stage?.toLowerCase() ?? "other";
            return dealKanbanColumnIds.has(stage) ? stage : "other";
          }}
          getColumnSubtext={(_columnId, columnItems) => {
            const stageDeals = columnItems
              .map((i) => dealById.get(Number(i.id)))
              .filter((d): d is Deal => Boolean(d));
            return getStageSubtext(stageDeals);
          }}
          onItemMove={handleDealKanbanMove}
          renderCard={(item) => {
            const deal = dealById.get(Number(item.id));
            if (!deal) return null;
            return (
              <DealKanbanCard
                deal={deal}
                formatCurrency={formatCurrency}
                onEdit={() => handleEdit(deal)}
                onDelete={() => handleDelete(deal)}
                onCardClick={() => router.push(`/sales/deals/${deal.id}`)}
              />
            );
          }}
          emptyMessage={
            isFiltering ? "No deals match your filters." : "No deals found."
          }
          loadingMessage="Loading deals…"
        />
      );
    }

    if (deals.length === 0) {
      return (
        <div className="flex h-48 items-center justify-center rounded-md border border-border bg-card text-sm text-muted-foreground">
          {isFiltering ? "No deals match your filters." : "No deals found."}
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 [&>*]:min-w-0">
        {deals.map((deal) => (
          <DealCard
            key={deal.id}
            deal={deal}
            formatCurrency={formatCurrency}
            onEdit={() => handleEdit(deal)}
            onDelete={() => handleDelete(deal)}
            onCardClick={() => router.push(`/sales/deals/${deal.id}`)}
          />
        ))}
      </div>
    );
  };

  const confirmDelete = async () => {
    if (!dealToDelete) return;
    try {
      await dealsApi.delete(dealToDelete.id);
      setDeals(deals.filter((d) => d.id !== dealToDelete.id));
      setDeleteDialogOpen(false);
      setDealToDelete(null);
      void mutateResource("/api/deals");
    } catch (error) {
      console.error("Error deleting deal:", error);
      alert("Failed to delete deal. Please try again.");
    }
  };

  const handleFormSuccess = (savedDeal?: Deal) => {
    setSheetOpen(false);
    setEditingDeal(undefined);
    if (savedDeal?.project) {
      setWonProjectBanner(savedDeal.project);
    }
    fetchDeals();
  };

  return (
    <PageShell fill className="bg-background text-foreground">
      <div className="mb-4 flex shrink-0 flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-muted-foreground">
              {loading
                ? "Loading…"
                : `${total} deal${total !== 1 ? "s" : ""}${
                    isFiltering ? " (filtered)" : ""
                  }`}
            </p>
          </div>
          <CollectionPageToolbar
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            newAction={{
              label: "New Deal",
              onClick: handleCreateNew,
              menuItems: [
                {
                  label: "Import",
                  onClick: () => setImportSheetOpen(true),
                  icon: <FileDown className="h-4 w-4" />,
                },
              ],
            }}
          >
            {selectedDeals.length > 0 && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setBulkDeleteOpen(true)}
                disabled={isBulkDeleting}
                aria-label={`Delete ${selectedDeals.length} selected deal${selectedDeals.length === 1 ? "" : "s"}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
            <Button
              onClick={fetchDeals}
              variant="outline"
              size="sm"
              disabled={loading}
            >
              <RefreshCw
                className={`size-4 ${loading ? "animate-spin" : ""}`}
              />
            </Button>
          </CollectionPageToolbar>
        </div>

        <CollectionFilterControls
          resource="deals"
          filterState={filterState}
          onApplySavedView={applyFilterState}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search deals…"
          isFiltering={isFiltering}
          onClearAll={clearFilters}
          definitions={definitions}
          facets={facets}
          onFacetChange={setFacetValues}
          numbers={numbers}
          onNumberRangeChange={setNumberRange}
          dates={dates}
          onDateRangeChange={setDateRange}
          getOptions={getOptions}
          loadOptions={loadOptions}
        />
      </div>

      <Dialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete deals</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete {selectedDeals.length} selected
              deal
              {selectedDeals.length === 1 ? "" : "s"}? This action cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setBulkDeleteOpen(false)}
              disabled={isBulkDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleBulkDelete}
              disabled={isBulkDeleting}
            >
              {isBulkDeleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {wonProjectBanner && (
        <WonProjectBanner
          project={wonProjectBanner}
          onDismiss={() => setWonProjectBanner(null)}
        />
      )}

      {moveErrorBanner && (
        <Alert variant="destructive" className="mb-4 shrink-0">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>{moveErrorBanner}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-6 w-6 shrink-0 self-end sm:self-auto"
              aria-label="Dismiss error"
              onClick={() => setMoveErrorBanner(null)}
            >
              <X className="h-4 w-4" />
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <div className="shrink-0 py-8 text-center text-destructive">
          {error}
        </div>
      )}

      {!error && deals.length > 0 && (
        <div
          className={cn(
            "min-h-0",
            viewMode === "kanban" && "flex flex-1 flex-col",
          )}
        >
          {renderDeals(viewMode)}
        </div>
      )}

      {!loading && !error && deals.length === 0 && (
        <div className="text-center py-16">
          <h3 className="text-xl mb-2">No deals yet</h3>
          <p className="text-muted-foreground">Create your first deal above.</p>
        </div>
      )}

      <DealFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onSuccess={handleFormSuccess}
        deal={editingDeal ?? null}
      />

      <DealImportSheet
        open={importSheetOpen}
        onOpenChange={setImportSheetOpen}
        onSuccess={handleFormSuccess}
      />

      <LostReasonDialog
        open={Boolean(pendingLostMove)}
        dealTitle={pendingLostMove ? dealDisplayTitle(pendingLostMove.deal) : undefined}
        submitting={lostMoveSubmitting}
        error={lostMoveError}
        onCancel={handleCancelLostMove}
        onConfirm={handleConfirmLostMove}
      />

      <WonScopeDialog
        open={Boolean(pendingWonMove)}
        dealTitle={pendingWonMove ? dealDisplayTitle(pendingWonMove.deal) : undefined}
        submitting={wonMoveSubmitting}
        error={wonMoveError}
        onCancel={handleCancelWonMove}
        onConfirm={handleConfirmWonMove}
      />

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete deal</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this deal? This action cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
