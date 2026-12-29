import { projectsApi, type Project } from "@/lib/api";

export const SUPPORT_PROJECT_STATUS_KEYS = new Set([
  "priority support",
  "maintainence",
  "maintenance",
]);

export const SUPPORT_SERVICE_KEYS = new Set([
  "support and maintenance",
  "support & maintenance",
]);

const PROJECTS_PAGE_SIZE = 100;

export function isSupportProjectStatus(status?: string | null): boolean {
  if (!status) return false;
  return SUPPORT_PROJECT_STATUS_KEYS.has(status.trim().toLowerCase());
}

function hasSupportService(
  servicesOffered?: string[] | null,
): boolean {
  if (!Array.isArray(servicesOffered)) return false;
  return servicesOffered.some(
    (service) =>
      typeof service === "string" &&
      SUPPORT_SERVICE_KEYS.has(service.trim().toLowerCase()),
  );
}

function isSupportProject(project: {
  status?: string | null;
  services_offered?: string[] | null;
}): boolean {
  return (
    isSupportProjectStatus(project.status) ||
    hasSupportService(project.services_offered)
  );
}

export function filterSupportProjects<
  T extends {
    id: number;
    status?: string | null;
    services_offered?: string[] | null;
  },
>(projects: T[]): T[] {
  const seen = new Set<number>();
  const result: T[] = [];
  for (const project of projects) {
    if (!isSupportProject(project) || seen.has(project.id)) continue;
    seen.add(project.id);
    result.push(project);
  }
  return result;
}

/** True when services_offered is non-empty and every entry is Support (&/and) Maintenance. */
export function hasOnlySupportService(
  servicesOffered?: string[] | null,
): boolean {
  if (!Array.isArray(servicesOffered)) return false;
  const normalized = servicesOffered
    .filter((s): s is string => typeof s === "string")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length > 0);
  if (normalized.length === 0) return false;
  return normalized.every((s) => SUPPORT_SERVICE_KEYS.has(s));
}

/**
 * Excludes projects from /projects when:
 * - status is Priority Support / Maintainence / Maintenance, OR
 * - services_offered contains ONLY Support (&/and) Maintenance.
 */
export function excludeHiddenFromProjectsPage<
  T extends { status?: string | null; services_offered?: string[] | null },
>(projects: T[]): T[] {
  return projects.filter(
    (project) =>
      !isSupportProjectStatus(project.status) &&
      !hasOnlySupportService(project.services_offered),
  );
}

/**
 * Fetches all pages from GET /api/projects.
 * Throws if any page fails so callers never render a partial list as complete.
 */
export async function fetchAllProjects(): Promise<Project[]> {
  const all: Project[] = [];
  let offset = 0;

  while (true) {
    const res = await projectsApi.getAll({
      limit: PROJECTS_PAGE_SIZE,
      offset,
    });
    const batch = Array.isArray(res.data) ? res.data : [];
    all.push(...batch);
    offset += batch.length;

    if (batch.length === 0 || offset >= res.total) {
      break;
    }
  }

  return all;
}
