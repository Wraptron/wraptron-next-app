/**
 * Client comparator mirroring backend lib/task-list-order.ts SQL.
 * Status order is read from fetched task_statuses only — never hard-coded.
 */

export type TaskStatusSortMeta = {
  name: string;
  category: string;
  sort_order: number;
};

export type TaskListSortable = {
  id: number;
  status: string;
  priority?: string | null;
  end_date?: string | null;
  number?: number | null;
};

export function taskClosedRank(
  status: TaskStatusSortMeta | undefined | null,
): number {
  if (!status) return 0;
  if (status.category === "done") return 1;
  if (status.name.toLowerCase() === "cancelled") return 2;
  return 0;
}

export function taskPriorityRank(
  priority: string | null | undefined,
): number {
  const p = (priority ?? "medium").toLowerCase();
  if (p === "urgent" || p === "critical") return 0;
  if (p === "high") return 1;
  if (p === "low") return 3;
  return 2;
}

/** Numeric key for Status column header sort (asc ≈ default workflow order). */
export function statusWorkflowSortKey(
  statusName: string,
  statusByName: Map<string, TaskStatusSortMeta>,
): number {
  const status = statusByName.get(statusName.toLowerCase());
  const closed = taskClosedRank(status);
  if (status?.sort_order == null) {
    return closed * 1_000_000 + 999_999;
  }
  return closed * 1_000_000 + (500_000 - status.sort_order);
}

function compareNullableNumberDescNullsLast(
  a: number | null | undefined,
  b: number | null | undefined,
): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return b - a;
}

function compareNullableDateAscNullsLast(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  if ((a == null || a === "") && (b == null || b === "")) return 0;
  if (a == null || a === "") return 1;
  if (b == null || b === "") return -1;
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function compareNullableNumberAscNullsLast(
  a: number | null | undefined,
  b: number | null | undefined,
): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return a - b;
}

export function buildStatusMetaByName(
  statuses: TaskStatusSortMeta[],
): Map<string, TaskStatusSortMeta> {
  const map = new Map<string, TaskStatusSortMeta>();
  for (const s of statuses) {
    map.set(s.name.toLowerCase(), s);
  }
  return map;
}

export function compareTasksByDefaultOrder(
  a: TaskListSortable,
  b: TaskListSortable,
  statusByName: Map<string, TaskStatusSortMeta>,
): number {
  const sa = statusByName.get(a.status.toLowerCase());
  const sb = statusByName.get(b.status.toLowerCase());

  const closed = taskClosedRank(sa) - taskClosedRank(sb);
  if (closed !== 0) return closed;

  const bySortOrder = compareNullableNumberDescNullsLast(
    sa?.sort_order,
    sb?.sort_order,
  );
  if (bySortOrder !== 0) return bySortOrder;

  const byPriority = taskPriorityRank(a.priority) - taskPriorityRank(b.priority);
  if (byPriority !== 0) return byPriority;

  const byEnd = compareNullableDateAscNullsLast(a.end_date, b.end_date);
  if (byEnd !== 0) return byEnd;

  const byNumber = compareNullableNumberAscNullsLast(a.number, b.number);
  if (byNumber !== 0) return byNumber;

  return a.id - b.id;
}

export function sortTasksByDefaultOrder<T extends TaskListSortable>(
  tasks: T[],
  statuses: TaskStatusSortMeta[],
): T[] {
  const statusByName = buildStatusMetaByName(statuses);
  return [...tasks].sort((a, b) =>
    compareTasksByDefaultOrder(a, b, statusByName),
  );
}
