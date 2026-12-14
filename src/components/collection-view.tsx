"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { ColumnResizeHandle } from "@/components/column-resize-handle";
import {
  SELECTION_COLUMN_ID,
  useIsBelowSm,
  useResizableTableColumns,
  type ColumnWidthMap,
} from "@/lib/resizable-table-columns";
import { cn } from "@/lib/utils";

export type CollectionItem = {
  id: string | number;
  title: React.ReactNode;
  description?: React.ReactNode;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
};

export type SortDirection = "asc" | "desc";

export type CollectionColumn = {
  id: string;
  header: React.ReactNode;
  cell: (item: CollectionItem) => React.ReactNode;
  className?: string;
  headerClassName?: string;
  /** Raw value used when sorting this column. Falls back to primitive cell output. */
  sortValue?: (
    item: CollectionItem,
  ) => string | number | Date | null | undefined;
  /** Raw value used when filtering this column. Falls back to sort/cell output. */
  filterValue?: (
    item: CollectionItem,
  ) => string | number | Date | null | undefined;
  /** Defaults to true except for action columns. */
  sortable?: boolean;
};

const NON_SORTABLE_COLUMN_IDS = new Set(["actions", "quick_actions"]);

function isColumnSortable(column: CollectionColumn): boolean {
  if (column.sortable === false) return false;
  if (NON_SORTABLE_COLUMN_IDS.has(column.id)) return false;
  return true;
}

function normalizeSortValue(
  value: string | number | Date | null | undefined,
): string | number {
  if (value == null || value === "") return "";
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  return value === "—" ? "" : value;
}

function getColumnSortValue(
  column: CollectionColumn,
  item: CollectionItem,
): string | number {
  if (column.sortValue) {
    return normalizeSortValue(column.sortValue(item));
  }

  if (column.id === "title" && typeof item.title === "string") {
    return item.title;
  }
  if (column.id === "description" && typeof item.description === "string") {
    return item.description;
  }
  if (column.id === "meta" && typeof item.meta === "string") {
    return item.meta;
  }

  const cellValue = column.cell(item);
  if (typeof cellValue === "string" || typeof cellValue === "number") {
    return normalizeSortValue(cellValue);
  }

  return "";
}

function compareSortValues(
  a: string | number,
  b: string | number,
  direction: SortDirection,
): number {
  if (a === b) return 0;

  const aEmpty = a === "";
  const bEmpty = b === "";
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;

  let cmp = 0;
  if (typeof a === "number" && typeof b === "number") {
    cmp = a - b;
  } else {
    cmp = String(a).localeCompare(String(b), undefined, {
      numeric: true,
      sensitivity: "base",
    });
  }

  return direction === "asc" ? cmp : -cmp;
}

export type CollectionColumnLabels = {
  title?: React.ReactNode;
  description?: React.ReactNode;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
};

interface CollectionViewProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  items: CollectionItem[];
  columns?: CollectionColumn[];
  columnLabels?: CollectionColumnLabels;
  emptyTitle?: React.ReactNode;
  emptyDescription?: React.ReactNode;
  emptyMessage?: React.ReactNode;
  /** Shown when items exist but filters exclude every row. */
  filteredEmptyTitle?: React.ReactNode;
  filteredEmptyDescription?: React.ReactNode;
  filteredEmptyMessage?: React.ReactNode;
  /** Pass true when parent filters are active (for empty-state copy). */
  hasActiveFilters?: boolean;
  loading?: boolean;
  loadingMessage?: React.ReactNode;
  className?: string;
  onRowClick?: (item: CollectionItem) => void;
  /** Matches deals list: checkbox column + row highlight */
  selectable?: boolean;
  selectedIds?: (string | number)[];
  onSelectedIdsChange?: (ids: (string | number)[]) => void;
  /** Column id rendered as primary cell (font-medium + optional link) */
  primaryColumnId?: string;
  getRowHref?: (item: CollectionItem) => string | undefined;
  /** Excel-style header row (e.g. inline add task at top). Shown even when the list is empty. */
  renderHeaderRow?: (context: {
    colSpan: number;
    columnCount: number;
    selectionEnabled: boolean;
  }) => React.ReactNode;
  /** Excel-style footer row (e.g. inline add task). Shown even when the list is empty. */
  renderFooterRow?: (context: {
    colSpan: number;
    columnCount: number;
    selectionEnabled: boolean;
  }) => React.ReactNode;
  /** Optional row rendered at the top of the table body (e.g. inline create). */
  leadingRow?: React.ReactNode;
  /**
   * Opt-in compact task-list density: fixed 44px rows, table-fixed layout,
   * tighter cell padding. Other collection pages must leave this unset.
   */
  compactRows?: boolean;
  /**
   * Opt-in Excel-style column resize. Requires `columnWidthStorageKey` and
   * `defaultColumnWidths`. Other collection pages must leave this unset.
   */
  resizableColumns?: boolean;
  columnWidthStorageKey?: string;
  defaultColumnWidths?: ColumnWidthMap;
  titleColumnId?: string;
  /**
   * When set and the user has not chosen a column sort, show this column's
   * sort indicator (desc) to reflect the server/default order.
   */
  defaultSortColumnId?: string;
}

function buildDefaultColumns(
  items: CollectionItem[],
  labels?: CollectionColumnLabels,
): CollectionColumn[] {
  const hasDescription = items.some((item) => item.description != null);
  const hasMeta = items.some((item) => item.meta != null);
  const hasActions = items.some((item) => item.actions != null);

  const columns: CollectionColumn[] = [
    {
      id: "title",
      header: labels?.title ?? "Name",
      headerClassName: "w-[300px]",
      cell: (item) => item.title,
    },
  ];

  if (hasDescription) {
    columns.push({
      id: "description",
      header: labels?.description ?? "Details",
      cell: (item) => item.description,
    });
  }

  if (hasMeta) {
    columns.push({
      id: "meta",
      header: labels?.meta ?? "Info",
      cell: (item) => item.meta,
    });
  }

  if (hasActions) {
    columns.push({
      id: "actions",
      header: labels?.actions ?? "",
      className: "text-right",
      headerClassName: "text-right",
      cell: (item) => item.actions,
    });
  }

  return columns;
}

function EmptyCell() {
  return <span className="text-muted-foreground">—</span>;
}

function renderCellValue(value: React.ReactNode) {
  if (value == null || value === "") {
    return <EmptyCell />;
  }
  return value;
}

export function CollectionView({
  title,
  description,
  items,
  columns: columnsProp,
  columnLabels,
  emptyTitle = "No items yet",
  emptyDescription = "Create a new item to get started.",
  emptyMessage,
  filteredEmptyTitle = "No matches",
  filteredEmptyDescription = "Try adjusting your search or filters.",
  filteredEmptyMessage,
  hasActiveFilters = false,
  loading = false,
  loadingMessage = "Loading…",
  className,
  onRowClick,
  selectable = false,
  selectedIds = [],
  onSelectedIdsChange,
  primaryColumnId,
  getRowHref,
  renderHeaderRow,
  renderFooterRow,
  leadingRow,
  compactRows = false,
  resizableColumns = false,
  columnWidthStorageKey,
  defaultColumnWidths,
  titleColumnId = "title",
  defaultSortColumnId,
}: CollectionViewProps) {
  const columns = columnsProp ?? buildDefaultColumns(items, columnLabels);
  const resolvedPrimaryColumnId = primaryColumnId ?? columns[0]?.id;
  const selectionEnabled = selectable || !!onSelectedIdsChange;
  const colSpan = columns.length + (selectionEnabled ? 1 : 0);
  const belowSm = useIsBelowSm();
  const checkboxColClass = compactRows ? "w-10 !px-2" : "w-[50px]";
  const compactCellPad = compactRows ? "py-0" : undefined;
  const resizeEnabled =
    resizableColumns &&
    !!columnWidthStorageKey &&
    !!defaultColumnWidths;
  const {
    widths: columnWidths,
    setColumnWidth,
    resetColumnWidth,
    tableWidthStyle,
  } = useResizableTableColumns({
    storageKey: columnWidthStorageKey ?? "unused",
    defaults: defaultColumnWidths ?? {},
    enabled: resizeEnabled,
    titleColumnId,
  });
  const [sortConfig, setSortConfig] = useState<{
    columnId: string;
    direction: SortDirection;
  } | null>(null);

  const sortedItems = useMemo(() => {
    if (!sortConfig) return items;

    const column = columns.find((col) => col.id === sortConfig.columnId);
    if (!column || !isColumnSortable(column)) return items;

    return [...items].sort((a, b) =>
      compareSortValues(
        getColumnSortValue(column, a),
        getColumnSortValue(column, b),
        sortConfig.direction,
      ),
    );
  }, [columns, items, sortConfig]);

  const handleSort = (column: CollectionColumn) => {
    if (!isColumnSortable(column)) return;

    setSortConfig((current) => {
      if (current?.columnId === column.id) {
        // asc → desc → clear back to server/default order
        if (current.direction === "asc") {
          return { columnId: column.id, direction: "desc" };
        }
        return null;
      }
      return { columnId: column.id, direction: "asc" };
    });
  };

  const isItemSelected = (id: string | number) =>
    selectedIds.some((selectedId) => String(selectedId) === String(id));

  const visibleItemsSelectedCount = items.filter((item) =>
    isItemSelected(item.id),
  ).length;
  const allSelected =
    items.length > 0 && visibleItemsSelectedCount === items.length;
  const someSelected =
    visibleItemsSelectedCount > 0 && visibleItemsSelectedCount < items.length;
  const headerChecked: boolean | "indeterminate" = allSelected
    ? true
    : someSelected
      ? "indeterminate"
      : false;

  const toggleItemSelection = (id: string | number) => {
    if (!onSelectedIdsChange) return;
    if (isItemSelected(id)) {
      onSelectedIdsChange(
        selectedIds.filter((selectedId) => String(selectedId) !== String(id)),
      );
    } else {
      onSelectedIdsChange([...selectedIds, id]);
    }
  };

  const toggleAllItems = () => {
    if (!onSelectedIdsChange) return;
    if (allSelected) {
      const visibleIdsSet = new Set(items.map((item) => String(item.id)));
      onSelectedIdsChange(
        selectedIds.filter(
          (selectedId) => !visibleIdsSet.has(String(selectedId)),
        ),
      );
    } else {
      const selectedSet = new Set(
        selectedIds.map((selectedId) => String(selectedId)),
      );
      const newSelected = [...selectedIds];
      for (const item of items) {
        if (!selectedSet.has(String(item.id))) {
          newSelected.push(item.id);
        }
      }
      onSelectedIdsChange(newSelected);
    }
  };

  const renderDataCell = (item: CollectionItem, column: CollectionColumn) => {
    const value = column.cell(item);
    const isPrimary = column.id === resolvedPrimaryColumnId;
    const href = isPrimary ? getRowHref?.(item) : undefined;

    if (isPrimary && href) {
      return (
        <Link
          href={href}
          className={cn(
            "font-medium text-foreground hover:underline",
            compactRows && "block min-w-0 truncate",
          )}
          onClick={(e) => e.stopPropagation()}
          title={
            compactRows && typeof item.title === "string"
              ? item.title
              : undefined
          }
        >
          {renderCellValue(value)}
        </Link>
      );
    }

    if (isPrimary) {
      return (
        <span
          className={cn("font-medium", compactRows && "block min-w-0 truncate")}
          title={
            compactRows && typeof item.title === "string"
              ? item.title
              : undefined
          }
        >
          {renderCellValue(value)}
        </span>
      );
    }

    return renderCellValue(value);
  };

  return (
    <div
      className={cn(
        "rounded-md border border-border bg-card text-card-foreground",
        className,
      )}
    >
      {(title || description) && (
        <div className="border-b border-border px-4 py-3">
          {title && (
            <p className="text-sm font-semibold leading-none">{title}</p>
          )}
          {description && (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          )}
        </div>
      )}

      <Table
        className={cn((compactRows || resizeEnabled) && "table-fixed")}
        style={
          resizeEnabled && tableWidthStyle && !(compactRows && belowSm)
            ? { width: tableWidthStyle }
            : undefined
        }
      >
        {resizeEnabled && !(compactRows && belowSm) ? (
          <colgroup>
            {selectionEnabled ? (
              <col
                style={{
                  width:
                    columnWidths[SELECTION_COLUMN_ID] != null
                      ? `${columnWidths[SELECTION_COLUMN_ID]}px`
                      : undefined,
                }}
              />
            ) : null}
            {columns.map((column) => {
              const width = columnWidths[column.id];
              return (
                <col
                  key={column.id}
                  style={{
                    width: typeof width === "number" ? `${width}px` : undefined,
                  }}
                />
              );
            })}
          </colgroup>
        ) : null}
        <TableHeader className="bg-muted/50">
          <TableRow className={cn("hover:bg-transparent", compactRows && "h-11")}>
            {selectionEnabled && (
              <TableHead
                className={cn(
                  checkboxColClass,
                  compactCellPad,
                  resizeEnabled && "relative",
                )}
              >
                <Checkbox
                  checked={headerChecked}
                  onCheckedChange={toggleAllItems}
                  onClick={(e) => e.stopPropagation()}
                  disabled={loading || items.length === 0}
                  aria-label="Select all rows"
                />
                {resizeEnabled ? (
                  <ColumnResizeHandle
                    columnId={SELECTION_COLUMN_ID}
                    widths={columnWidths}
                    onResize={setColumnWidth}
                    onReset={resetColumnWidth}
                    titleColumnId={titleColumnId}
                  />
                ) : null}
              </TableHead>
            )}
            {columns.map((column) => {
              const sortable = isColumnSortable(column);
              const isUserSorted = sortConfig?.columnId === column.id;
              const isDefaultSorted =
                !sortConfig &&
                !!defaultSortColumnId &&
                column.id === defaultSortColumnId;
              const isActive = isUserSorted || isDefaultSorted;
              const activeDirection: SortDirection | null = isUserSorted
                ? sortConfig.direction
                : isDefaultSorted
                  ? "desc"
                  : null;
              const isRightAligned =
                column.headerClassName?.includes("text-right");

              return (
                <TableHead
                  key={column.id}
                  className={cn(
                    column.headerClassName,
                    compactCellPad,
                    compactRows && "whitespace-nowrap",
                    resizeEnabled && "relative",
                    sortable &&
                    "group cursor-pointer select-none transition-colors hover:bg-muted/50",
                  )}
                  onClick={sortable ? () => handleSort(column) : undefined}
                  aria-sort={
                    sortable && activeDirection
                      ? activeDirection === "asc"
                        ? "ascending"
                        : "descending"
                      : undefined
                  }
                >
                  <div
                    className={cn(
                      "flex items-center gap-1",
                      isRightAligned && "justify-end",
                      column.id === resolvedPrimaryColumnId &&
                        compactRows &&
                        "min-w-0",
                    )}
                  >
                    <span
                      className={cn(
                        column.id === resolvedPrimaryColumnId &&
                          compactRows &&
                          "truncate",
                      )}
                    >
                      {column.header}
                    </span>
                    {sortable &&
                      (isActive && activeDirection ? (
                        activeDirection === "asc" ? (
                          <ArrowUp className="h-3 w-3 shrink-0" />
                        ) : (
                          <ArrowDown className="h-3 w-3 shrink-0" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3 w-3 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-50" />
                      ))}
                  </div>
                  {resizeEnabled ? (
                    <ColumnResizeHandle
                      columnId={column.id}
                      widths={columnWidths}
                      onResize={setColumnWidth}
                      onReset={resetColumnWidth}
                      titleColumnId={titleColumnId}
                    />
                  ) : null}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {leadingRow}
          {/* Only replace the body with a loading row on the true first load.
              If rows already exist, keep them visible while data revalidates. */}
          {loading && items.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={colSpan}
                className="h-24 text-center text-muted-foreground"
              >
                {loadingMessage}
              </TableCell>
            </TableRow>
          ) : items.length === 0 && !renderHeaderRow && !renderFooterRow && !leadingRow ? (
            <TableRow>
              <TableCell
                colSpan={colSpan}
                className="h-24 text-center text-muted-foreground"
              >
                {hasActiveFilters
                  ? (filteredEmptyMessage ?? (
                    <div>
                      <p className="font-medium text-foreground">
                        {filteredEmptyTitle}
                      </p>
                      {filteredEmptyDescription && (
                        <p className="mt-1 text-sm text-muted-foreground">
                          {filteredEmptyDescription}
                        </p>
                      )}
                    </div>
                  ))
                  : (emptyMessage ?? (
                    <div>
                      <p className="font-medium text-foreground">
                        {emptyTitle}
                      </p>
                      {emptyDescription && (
                        <p className="mt-1 text-sm text-muted-foreground">
                          {emptyDescription}
                        </p>
                      )}
                    </div>
                  ))}
              </TableCell>
            </TableRow>
          ) : (
            <>
              {renderHeaderRow?.({
                colSpan,
                columnCount: columns.length,
                selectionEnabled,
              })}
              {items.length === 0 && hasActiveFilters ? (
                <TableRow>
                  <TableCell
                    colSpan={colSpan}
                    className="h-16 text-center text-muted-foreground"
                  >
                    {filteredEmptyMessage ?? (
                      <div>
                        <p className="font-medium text-foreground">
                          {filteredEmptyTitle}
                        </p>
                        {filteredEmptyDescription && (
                          <p className="mt-1 text-sm text-muted-foreground">
                            {filteredEmptyDescription}
                          </p>
                        )}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                sortedItems.map((item) => {
                  const isSelected = isItemSelected(item.id);
                  return (
                    <TableRow
                      key={item.id}
                      className={cn(
                        (onRowClick || getRowHref) &&
                        "cursor-pointer hover:bg-muted/50",
                        isSelected && "bg-accent",
                        compactRows && "h-11",
                      )}
                      onClick={
                        onRowClick ? () => onRowClick(item) : undefined
                      }
                    >
                      {selectionEnabled && (
                        <TableCell
                          className={cn(checkboxColClass, compactCellPad)}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() =>
                              toggleItemSelection(item.id)
                            }
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Select row ${item.id}`}
                          />
                        </TableCell>
                      )}
                      {columns.map((column) => (
                        <TableCell
                          key={column.id}
                          className={cn(
                            column.className,
                            compactCellPad,
                            compactRows &&
                              column.id !== resolvedPrimaryColumnId &&
                              "whitespace-nowrap overflow-hidden",
                          )}
                        >
                          {renderDataCell(item, column)}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })
              )}
              {renderFooterRow?.({
                colSpan,
                columnCount: columns.length,
                selectionEnabled,
              })}
            </>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
