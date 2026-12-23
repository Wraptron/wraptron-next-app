/**
 * Client comparator mirroring backend lib/project-list-order.ts SQL.
 * Status order is read from fetched project_statuses only — never hard-coded.
 */

export type ProjectStatusSortMeta = {
  name: string;
  sort_order: number;
};

export type ProjectListSortable = {
  id: number;
  status?: string | null;
  project_name: string;
  target_date?: string | null;
};

export function projectListRank(
  status: ProjectStatusSortMeta | undefined | null,
): number {
  if (!status) return 1;
  if (status.name.toLowerCase() === "archived") return 2;
  return 0;
}

export function buildProjectStatusMetaByName(
  statuses: ProjectStatusSortMeta[],
): Map<string, ProjectStatusSortMeta> {
  const map = new Map<string, ProjectStatusSortMeta>();
  for (const s of statuses) {
    map.set(s.name.toLowerCase(), s);
  }
  return map;
}

/** Numeric key for Status column header sort (asc ≈ default pipeline order). */
export function projectStatusPipelineSortKey(
  statusName: string | null | undefined,
  statusByName: Map<string, ProjectStatusSortMeta>,
): number {
  const status = statusName
    ? statusByName.get(statusName.toLowerCase())
    : undefined;
  const rank = projectListRank(status);
  if (rank === 1) return 1_000_000 + 500_000;
  if (rank === 2) return 2_000_000;
  return rank * 1_000_000 + (status?.sort_order ?? 0);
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

export function compareProjectsByDefaultOrder(
  a: ProjectListSortable,
  b: ProjectListSortable,
  statusByName: Map<string, ProjectStatusSortMeta>,
): number {
  const sa = a.status ? statusByName.get(a.status.toLowerCase()) : undefined;
  const sb = b.status ? statusByName.get(b.status.toLowerCase()) : undefined;

  const rank = projectListRank(sa) - projectListRank(sb);
  if (rank !== 0) return rank;

  const orderA = sa?.sort_order;
  const orderB = sb?.sort_order;
  if (orderA == null && orderB == null) {
    // both unmatched
  } else if (orderA == null) {
    return 1;
  } else if (orderB == null) {
    return -1;
  } else if (orderA !== orderB) {
    return orderA - orderB;
  }

  const byDate = compareNullableDateAscNullsLast(a.target_date, b.target_date);
  if (byDate !== 0) return byDate;

  const nameCmp = a.project_name
    .toLowerCase()
    .localeCompare(b.project_name.toLowerCase());
  if (nameCmp !== 0) return nameCmp;

  return a.id - b.id;
}

export function sortProjectsByDefaultOrder<T extends ProjectListSortable>(
  projects: T[],
  statuses: ProjectStatusSortMeta[],
): T[] {
  const statusByName = buildProjectStatusMetaByName(statuses);
  return [...projects].sort((a, b) =>
    compareProjectsByDefaultOrder(a, b, statusByName),
  );
}
