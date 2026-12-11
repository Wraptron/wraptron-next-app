"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

export const SELECTION_COLUMN_ID = "__selection";

export const MIN_COL_WIDTH = 60;
export const MAX_TITLE_COL_WIDTH = 2000;
export const MAX_OTHER_COL_WIDTH = 400;

/** `null` means remaining-space / auto (used for Title until the user resizes it). */
export type ColumnWidthMap = Record<string, number | null>;

export const ORG_TASKS_COL_WIDTHS_KEY = "tasks_list_col_widths";
export const PROJECT_TASKS_COL_WIDTHS_KEY = "project_tasks_list_col_widths";

/** Defaults for org `/tasks` list (title stays auto until resized). */
export const ORG_TASKS_DEFAULT_COL_WIDTHS: ColumnWidthMap = {
  [SELECTION_COLUMN_ID]: 50,
  key: 100,
  title: null,
  status: 140,
  priority: 100,
  assignee: 56,
  deadline: 130,
};

/** Defaults for project TaskListView (title stays auto until resized). */
export const PROJECT_TASKS_DEFAULT_COL_WIDTHS: ColumnWidthMap = {
  [SELECTION_COLUMN_ID]: 50,
  key: 100,
  title: null,
  status: 140,
  priority: 100,
  assignee: 56,
  end_date: 130,
};

export function maxWidthForColumn(
  columnId: string,
  titleColumnId = "title",
): number {
  return columnId === titleColumnId ? MAX_TITLE_COL_WIDTH : MAX_OTHER_COL_WIDTH;
}

export function clampColumnWidth(
  columnId: string,
  width: number,
  titleColumnId = "title",
): number {
  return Math.min(
    maxWidthForColumn(columnId, titleColumnId),
    Math.max(MIN_COL_WIDTH, Math.round(width)),
  );
}

function isValidWidthMap(
  value: unknown,
  allowedIds: Set<string>,
): value is ColumnWidthMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  for (const [key, width] of Object.entries(value as Record<string, unknown>)) {
    if (!allowedIds.has(key)) continue;
    if (width !== null && (typeof width !== "number" || !Number.isFinite(width))) {
      return false;
    }
  }
  return true;
}

export function loadColumnWidths(
  storageKey: string,
  defaults: ColumnWidthMap,
): ColumnWidthMap {
  const next: ColumnWidthMap = { ...defaults };
  if (typeof window === "undefined") return next;

  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return next;
    const parsed: unknown = JSON.parse(raw);
    const allowed = new Set(Object.keys(defaults));
    if (!isValidWidthMap(parsed, allowed)) return next;

    for (const id of allowed) {
      if (!(id in parsed)) continue;
      const value = parsed[id];
      if (value === null) {
        next[id] = null;
      } else if (typeof value === "number") {
        next[id] = clampColumnWidth(id, value);
      }
    }
  } catch {
    return { ...defaults };
  }

  return next;
}

export function saveColumnWidths(
  storageKey: string,
  widths: ColumnWidthMap,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(widths));
  } catch {
    // Ignore quota / private-mode failures.
  }
}

export function sumDefinedWidths(widths: ColumnWidthMap): number {
  let sum = 0;
  for (const value of Object.values(widths)) {
    if (typeof value === "number") sum += value;
  }
  return sum;
}

export function useResizableTableColumns({
  storageKey,
  defaults,
  enabled = true,
  titleColumnId = "title",
}: {
  storageKey: string;
  defaults: ColumnWidthMap;
  enabled?: boolean;
  titleColumnId?: string;
}) {
  const [widths, setWidths] = useState<ColumnWidthMap>(() =>
    enabled ? loadColumnWidths(storageKey, defaults) : { ...defaults },
  );

  useEffect(() => {
    if (!enabled) return;
    saveColumnWidths(storageKey, widths);
  }, [enabled, storageKey, widths]);

  const setColumnWidth = useCallback(
    (columnId: string, width: number) => {
      setWidths((prev) => ({
        ...prev,
        [columnId]: clampColumnWidth(columnId, width, titleColumnId),
      }));
    },
    [titleColumnId],
  );

  const resetColumnWidth = useCallback(
    (columnId: string) => {
      setWidths((prev) => ({
        ...prev,
        [columnId]:
          columnId in defaults ? defaults[columnId] : prev[columnId] ?? null,
      }));
    },
    [defaults],
  );

  const titleIsAuto = widths[titleColumnId] == null;

  const tableWidthStyle = useMemo(() => {
    if (!enabled) return undefined;
    if (titleIsAuto) return "100%";
    const sum = sumDefinedWidths(widths);
    return `max(100%, ${sum}px)`;
  }, [enabled, titleIsAuto, widths]);

  return {
    widths,
    setColumnWidth,
    resetColumnWidth,
    tableWidthStyle,
    titleIsAuto,
  };
}
