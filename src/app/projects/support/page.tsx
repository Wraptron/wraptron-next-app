"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { RefreshCw, AlertCircle, X } from "lucide-react";
import {
  getApiErrorMessage,
  projectsApi,
  projectStatusesApi,
  type Project,
} from "@/lib/api";
import { buildSwrKey, mutateResource } from "@/lib/swr";
import { useOrganization } from "@/contexts/organization-context";
import { usePageTitle } from "@/contexts/page-title-context";
import { PageShell } from "@/components/page-shell";
import {
  ProjectCard,
  formatProjectManager,
  formatProjectSponsor,
  formatTargetDate,
  getStatusColor,
} from "@/components/project-card";
import { ProjectTaskCompletion } from "@/components/project-task-completion";
import { TargetDateStatusLabel } from "@/components/target-date-status-label";
import {
  CollectionPageToolbar,
  useCollectionViewMode,
  type CollectionViewMode,
} from "@/components/collection-page-toolbar";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { formatProjectDate } from "@/lib/format-date";
import {
  fetchAllProjects,
  filterSupportProjects,
  isSupportProjectStatus,
} from "@/lib/project-support";
import { sortProjectsByDefaultOrder } from "@/lib/project-list-order";
import { cn } from "@/lib/utils";

const supportProjectHref = (id: number) => `/projects/${id}?from=support`;

function SupportKanbanCard({
  project,
  onClick,
}: {
  project: Project;
  onClick: () => void;
}) {
  const sponsorName = formatProjectSponsor(project);
  const managerName = formatProjectManager(project);

  return (
    <Card
      className="min-w-0 cursor-pointer gap-0 overflow-hidden border border-border bg-card py-0 shadow-none"
      onClick={onClick}
    >
      <CardContent className="min-w-0 space-y-2 p-3">
        <div className="flex min-w-0 items-start gap-1.5">
          <KanbanDragHandle label="Drag project" />
          <h4
            className="line-clamp-2 min-w-0 flex-1 break-words text-sm font-semibold"
            title={project.project_name}
          >
            {project.project_name}
          </h4>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge className={cn(getStatusColor(project.status), "text-[10px]")}>
            {project.status || "No status"}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {project.tasks?.length ?? project.task_count ?? 0} tasks
          </span>
        </div>
        <ProjectTaskCompletion
          tasks={project.tasks}
          taskCount={project.task_count}
          completedTaskCount={project.completed_task_count}
          variant="compact"
        />
        <div className="space-y-1 text-xs text-muted-foreground">
          <div className="flex justify-between gap-2">
            <span className="shrink-0">Sponsor:</span>
            <span className="truncate text-right" title={sponsorName}>
              {sponsorName}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="shrink-0">Manager:</span>
            <span className="truncate text-right" title={managerName}>
              {managerName}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="shrink-0">Target:</span>
            <span className="whitespace-nowrap text-right">
              {formatTargetDate(project.target_date)}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function ProjectsSupportPage() {
  const router = useRouter();
  const { setTitle } = usePageTitle();
  const { activeOrg } = useOrganization();
  const orgId = activeOrg?.id != null ? Number(activeOrg.id) : 0;

  const [viewMode, setViewMode] = useCollectionViewMode(
    "support_projects_view_mode",
    "card",
  );
  const [projectsOverride, setProjectsOverride] = useState<Project[] | null>(
    null,
  );
  const [moveError, setMoveError] = useState<string | null>(null);
  const inFlightIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    setTitle("Support");
    return () => setTitle(null);
  }, [setTitle]);

  const {
    data: allProjects,
    error: projectsErr,
    isLoading: projectsLoading,
    isValidating: projectsValidating,
    mutate: mutateProjects,
  } = useSWR(
    buildSwrKey("/api/projects?scope=all", orgId),
    fetchAllProjects,
    { dedupingInterval: 5000 },
  );

  useEffect(() => {
    setProjectsOverride(null);
  }, [allProjects]);

  const { data: statusesRes } = useSWR(
    buildSwrKey("/api/project-statuses", orgId),
    () => projectStatusesApi.getAll(),
    { dedupingInterval: 10000 },
  );

  const statusesSorted = useMemo(() => {
    const list = statusesRes?.data ?? [];
    return [...list].sort((a, b) => {
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return a.id - b.id;
    });
  }, [statusesRes?.data]);

  const loading = !allProjects && !projectsErr && projectsLoading;
  const error = projectsErr
    ? getApiErrorMessage(projectsErr, "Failed to load support projects.")
    : null;

  const rawProjects = projectsOverride ?? allProjects;

  const sortedProjects = useMemo(() => {
    if (error || !rawProjects) return [];
    const supportOnly = filterSupportProjects(rawProjects);
    return sortProjectsByDefaultOrder(supportOnly, statusesSorted);
  }, [rawProjects, error, statusesSorted]);

  const projectById = useMemo(
    () => new Map(sortedProjects.map((p) => [p.id, p])),
    [sortedProjects],
  );

  const collectionItems = useMemo<CollectionItem[]>(
    () =>
      sortedProjects.map((project) => ({
        id: project.id,
        title: project.project_name,
        description: formatProjectSponsor(project),
        meta: project.status || "No status",
      })),
    [sortedProjects],
  );

  const columns = useMemo<CollectionColumn[]>(
    () => [
      {
        id: "project_name",
        header: "Project Name",
        headerClassName: "w-[260px]",
        sortValue: (item) => projectById.get(Number(item.id))?.project_name ?? "",
        cell: (item) => {
          const project = projectById.get(Number(item.id));
          return project ? (
            <span className="font-medium">{project.project_name}</span>
          ) : (
            "—"
          );
        },
      },
      {
        id: "status",
        header: "Status",
        sortValue: (item) => projectById.get(Number(item.id))?.status ?? "",
        cell: (item) => {
          const project = projectById.get(Number(item.id));
          if (!project) return "—";
          return (
            <Badge className={getStatusColor(project.status)}>
              {project.status || "No status"}
            </Badge>
          );
        },
      },
      {
        id: "progress",
        header: "Progress",
        cell: (item) => {
          const project = projectById.get(Number(item.id));
          if (!project) return "—";
          return (
            <ProjectTaskCompletion
              tasks={project.tasks}
              taskCount={project.task_count}
              completedTaskCount={project.completed_task_count}
              variant="compact"
            />
          );
        },
      },
      {
        id: "tasks",
        header: "Tasks",
        sortValue: (item) => {
          const project = projectById.get(Number(item.id));
          return project?.tasks?.length ?? project?.task_count ?? 0;
        },
        cell: (item) => {
          const project = projectById.get(Number(item.id));
          return project
            ? project.tasks?.length ?? project.task_count ?? 0
            : "—";
        },
      },
      {
        id: "sponsor",
        header: "Sponsor",
        sortValue: (item) => {
          const project = projectById.get(Number(item.id));
          return project ? formatProjectSponsor(project) : "";
        },
        cell: (item) => {
          const project = projectById.get(Number(item.id));
          return project ? formatProjectSponsor(project) : "—";
        },
      },
      {
        id: "manager",
        header: "Manager",
        sortValue: (item) => {
          const project = projectById.get(Number(item.id));
          return project ? formatProjectManager(project) : "";
        },
        cell: (item) => {
          const project = projectById.get(Number(item.id));
          return project ? formatProjectManager(project) : "—";
        },
      },
      {
        id: "created_at",
        header: "Created Date",
        sortValue: (item) => projectById.get(Number(item.id))?.created_at ?? "",
        cell: (item) => {
          const project = projectById.get(Number(item.id));
          return project ? formatProjectDate(project.created_at) : "—";
        },
      },
      {
        id: "target_date",
        header: "Target Date",
        sortValue: (item) =>
          projectById.get(Number(item.id))?.target_date ?? "",
        cell: (item) => {
          const project = projectById.get(Number(item.id));
          if (!project) return "—";
          return (
            <div className="space-y-0.5">
              <div>{formatTargetDate(project.target_date)}</div>
              <TargetDateStatusLabel
                targetDate={project.target_date}
                projectStatus={project.status}
              />
            </div>
          );
        },
      },
    ],
    [projectById],
  );

  const kanbanColumns = useMemo<CollectionKanbanColumn[]>(() => {
    const projectStatusKeys = new Set(
      sortedProjects.map((p) => (p.status ?? "").trim().toLowerCase()),
    );
    const cols: CollectionKanbanColumn[] = [];
    const seen = new Set<string>();

    for (const status of statusesSorted) {
      const key = status.name.trim().toLowerCase();
      if (isSupportProjectStatus(status.name) || projectStatusKeys.has(key)) {
        if (!seen.has(key)) {
          seen.add(key);
          cols.push({ id: key, label: status.name });
        }
      }
    }

    if (cols.length === 0) {
      cols.push(
        { id: "priority support", label: "Priority Support" },
        { id: "maintainence", label: "Maintainence" },
      );
      seen.add("priority support");
      seen.add("maintainence");
    }

    const hasOther = sortedProjects.some((p) => {
      const key = (p.status ?? "").trim().toLowerCase();
      return !seen.has(key);
    });
    if (hasOther) {
      cols.push({ id: "other", label: "Other" });
    }
    return cols;
  }, [sortedProjects, statusesSorted]);

  const kanbanColumnIds = useMemo(
    () => new Set(kanbanColumns.map((c) => c.id)),
    [kanbanColumns],
  );

  const handleKanbanMove = useCallback(
    async (item: CollectionItem, toColumnId: string) => {
      const project = projectById.get(Number(item.id));
      if (!project || toColumnId === "other") return;
      if (inFlightIdsRef.current.has(project.id)) return;

      const statusMatch = statusesSorted.find(
        (s) => s.name.trim().toLowerCase() === toColumnId.toLowerCase(),
      );
      const colMatch = kanbanColumns.find((c) => c.id === toColumnId);
      const colLabel =
        typeof colMatch?.label === "string" ? colMatch.label : toColumnId;
      const newStatus = statusMatch?.name ?? colLabel;

      if (
        newStatus.trim().toLowerCase() ===
        (project.status?.trim().toLowerCase() ?? "")
      ) {
        return;
      }

      setMoveError(null);
      const baseList = projectsOverride ?? allProjects ?? [];
      const oldStatus = project.status;
      inFlightIdsRef.current.add(project.id);
      setProjectsOverride(
        baseList.map((p) =>
          p.id === project.id ? { ...p, status: newStatus } : p,
        ),
      );

      try {
        await projectsApi.update(project.id, { status: newStatus });
        void mutateResource("/api/projects");
      } catch (err) {
        setProjectsOverride(
          baseList.map((p) =>
            p.id === project.id ? { ...p, status: oldStatus } : p,
          ),
        );
        setMoveError(
          getApiErrorMessage(err, "Failed to update project status."),
        );
      } finally {
        inFlightIdsRef.current.delete(project.id);
      }
    },
    [allProjects, kanbanColumns, projectById, projectsOverride, statusesSorted],
  );

  const handleRefresh = useCallback(() => {
    setProjectsOverride(null);
    setMoveError(null);
    void mutateProjects();
  }, [mutateProjects]);

  const renderContent = (mode: CollectionViewMode) => {
    if (mode === "list") {
      return (
        <CollectionView
          loading={loading}
          items={collectionItems}
          columns={columns}
          primaryColumnId="project_name"
          getRowHref={(item) => supportProjectHref(Number(item.id))}
          onRowClick={(item) => router.push(supportProjectHref(Number(item.id)))}
          emptyMessage="No support projects."
          loadingMessage="Loading support projects…"
        />
      );
    }

    if (mode === "kanban") {
      return (
        <CollectionKanbanView
          loading={loading}
          items={collectionItems}
          columns={kanbanColumns}
          groupBy={(item) => {
            const project = projectById.get(Number(item.id));
            const key = (project?.status ?? "").trim().toLowerCase();
            return kanbanColumnIds.has(key) ? key : "other";
          }}
          getColumnSubtext={(_colId, colItems) =>
            `${colItems.length} project${colItems.length === 1 ? "" : "s"}`
          }
          onItemMove={handleKanbanMove}
          renderCard={(item) => {
            const project = projectById.get(Number(item.id));
            if (!project) return null;
            return (
              <SupportKanbanCard
                project={project}
                onClick={() => router.push(supportProjectHref(project.id))}
              />
            );
          }}
          emptyMessage="No support projects."
          loadingMessage="Loading support projects…"
        />
      );
    }

    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 [&>*]:min-w-0">
        {sortedProjects.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            showSponsor
            fromSupport
          />
        ))}
      </div>
    );
  };

  return (
    <PageShell fill className="bg-background text-foreground">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Support</h1>
        </div>
        <CollectionPageToolbar
          viewMode={viewMode}
          onViewModeChange={setViewMode}
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={loading || projectsValidating}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${
                loading || projectsValidating ? "animate-spin" : ""
              }`}
            />
            Refresh
          </Button>
        </CollectionPageToolbar>
      </div>

      {moveError && (
        <Alert variant="destructive" className="mb-4 shrink-0">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>{moveError}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-6 w-6 shrink-0 self-end sm:self-auto"
              aria-label="Dismiss error"
              onClick={() => setMoveError(null)}
            >
              <X className="h-4 w-4" />
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {loading && (
        <div className="flex h-48 items-center justify-center rounded-md border border-border bg-card text-sm text-muted-foreground">
          Loading support projects…
        </div>
      )}

      {!loading && error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Failed to load support projects</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>{error}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefresh}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!loading && !error && sortedProjects.length === 0 && (
        <div className="flex h-48 flex-col items-center justify-center rounded-md border border-border bg-card px-4 text-center">
          <h2 className="text-base font-medium">No support projects</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Projects with status Priority Support or Maintenance, or with
            Support &amp; Maintenance in services offered, will appear here.
          </p>
        </div>
      )}

      {!loading && !error && sortedProjects.length > 0 && (
        <div
          className={cn(
            "min-h-0",
            viewMode === "kanban" && "flex flex-1 flex-col",
          )}
        >
          {renderContent(viewMode)}
        </div>
      )}
    </PageShell>
  );
}
