"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

export const SELECTION_COLUMN_ID = "__selection";

export const MIN_COL_WIDTH = 60;
/** Checkbox is 16px; 36px is the control plus a little padding. */
export const MIN_CHECKBOX_COL_WIDTH = 36;
export const MAX_TITLE_COL_WIDTH = 2000;
export const MAX_OTHER_COL_WIDTH = 400;

/** Checkbox column: 16px control plus px-2. */
export const TASK_CHECKBOX_COL_WIDTH = 40;
/**
 * Mono text-xs keys on one line. Longest real key is WRAP2-14 (8 chars);
 * 100px also fits a 6-letter key plus a 3-digit number.
 */
export const TASK_KEY_COL_WIDTH = 100;
/**
 * Assignee and Approver. 56px clips the header. 80px still parks the last
 * letter of "Approver" on the cell edge once the project list's drag handle
 * is included, so both columns are 96px.
 */
export const TASK_PERSON_COL_WIDTH = 96;
/** Org `/tasks` Project column (between Title and Status). */
export const TASK_PROJECT_COL_WIDTH = 156;

/**
 * Bump when checkbox/key defaults change so previously saved widths
 * (including the 60px clamp of the old 50px checkbox) are not reapplied.
 * v3: Project column restored on org `/tasks`.
 */
const COL_WIDTH_LAYOUT_VERSION = 3;

const LAYOUT_RESET_COLUMN_IDS = new Set<string>([
  SELECTION_COLUMN_ID,
  "key",
]);

/** Previous assignee default, and that default after the 60px clamp. */
const LEGACY_ASSIGNEE_WIDTHS = new Set([56, 60]);

/** `null` means remaining-space / auto (used for Title until the user resizes it). */
export type ColumnWidthMap = Record<string, number | null>;

export const ORG_TASKS_COL_WIDTHS_KEY = "tasks_list_col_widths";
export const PROJECT_TASKS_COL_WIDTHS_KEY = "project_tasks_list_col_widths";

/** Defaults for org `/tasks` list (title stays auto until resized). */
export const ORG_TASKS_DEFAULT_COL_WIDTHS: ColumnWidthMap = {
  [SELECTION_COLUMN_ID]: TASK_CHECKBOX_COL_WIDTH,
  key: TASK_KEY_COL_WIDTH,
  title: null,
  project: TASK_PROJECT_COL_WIDTH,
  status: 140,
  priority: 100,
  assignee: TASK_PERSON_COL_WIDTH,
  approver: TASK_PERSON_COL_WIDTH,
  deadline: 130,
};

/** Defaults for project TaskListView (title stays auto until resized). */
export const PROJECT_TASKS_DEFAULT_COL_WIDTHS: ColumnWidthMap = {
  [SELECTION_COLUMN_ID]: TASK_CHECKBOX_COL_WIDTH,
  key: TASK_KEY_COL_WIDTH,
  title: null,
  status: 140,
  priority: 100,
  assignee: TASK_PERSON_COL_WIDTH,
  approver: TASK_PERSON_COL_WIDTH,
  end_date: 130,
};

export function maxWidthForColumn(
  columnId: string,
  titleColumnId = "title",
): number {
  return columnId === titleColumnId ? MAX_TITLE_COL_WIDTH : MAX_OTHER_COL_WIDTH;
}

export function minWidthForColumn(columnId: string): number {
  if (columnId === SELECTION_COLUMN_ID) return MIN_CHECKBOX_COL_WIDTH;
  return MIN_COL_WIDTH;
}

export function clampColumnWidth(
  columnId: string,
  width: number,
  titleColumnId = "title",
): number {
  return Math.min(
    maxWidthForColumn(columnId, titleColumnId),
    Math.max(minWidthForColumn(columnId), Math.round(width)),
  );
}

function layoutVersionStorageKey(storageKey: string): string {
  return `${storageKey}__layout`;
}

function readLayoutVersion(storageKey: string): number {
  try {
    const raw = window.localStorage.getItem(layoutVersionStorageKey(storageKey));
    if (raw == null || raw === "") return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeLayoutVersion(storageKey: string): void {
  try {
    window.localStorage.setItem(
      layoutVersionStorageKey(storageKey),
      String(COL_WIDTH_LAYOUT_VERSION),
    );
  } catch {
    // Ignore quota / private-mode failures.
  }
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

    const staleLayout = readLayoutVersion(storageKey) < COL_WIDTH_LAYOUT_VERSION;

    for (const id of allowed) {
      if (!(id in parsed)) continue;
      // Old checkbox/key widths kept the gap; use the new defaults instead.
      if (staleLayout && LAYOUT_RESET_COLUMN_IDS.has(id)) continue;
      const value = parsed[id];
      if (
        staleLayout &&
        id === "assignee" &&
        typeof value === "number" &&
        LEGACY_ASSIGNEE_WIDTHS.has(value)
      ) {
        continue;
      }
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

const BELOW_SM_QUERY = "(max-width: 639px)";

function subscribeBelowSm(onStoreChange: () => void): () => void {
  const media = window.matchMedia(BELOW_SM_QUERY);
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
}

/** True below the `sm` breakpoint (640px), where Priority, Approver, and Deadline hide. */
export function useIsBelowSm(): boolean {
  return useSyncExternalStore(
    subscribeBelowSm,
    () => window.matchMedia(BELOW_SM_QUERY).matches,
    () => false,
  );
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
    writeLayoutVersion(storageKey);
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
