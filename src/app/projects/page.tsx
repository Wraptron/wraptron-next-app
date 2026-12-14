"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  projectsApi,
  projectStatusesApi,
  type Project,
  type ProjectStatus,
} from "@/lib/api";
import useSWR from "swr";
import { useOrganization } from "@/contexts/organization-context";
import { buildSwrKey, mutateResource } from "@/lib/swr";
import { usePageTitle } from "@/contexts/page-title-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ProjectFormSheet } from "@/components/project-form-sheet";
import { ProjectTaskCompletion } from "@/components/project-task-completion";
import {
  KanbanDragHandle,
  type KanbanDragHandleBindings,
} from "@/components/collection-kanban-view";
import {
  DndContext,
  DragOverlay,
  useSensor,
  useSensors,
  useDroppable,
  PointerSensor,
  DragStartEvent,
  DragEndEvent,
  DragOverEvent,
  TouchSensor,
  closestCorners,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { PageShell } from "@/components/page-shell";
import { TargetDateStatusLabel } from "@/components/target-date-status-label";
import { formatProjectDate } from "@/lib/format-date";
import {
  buildProjectStatusMetaByName,
  projectStatusPipelineSortKey,
  sortProjectsByDefaultOrder,
} from "@/lib/project-list-order";
import { cn } from "@/lib/utils";

import {
  Plus,
  Menu,
  LayoutGrid,
  Columns3,
  Edit,
  Trash2,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
} from "lucide-react";

/** Locale-based formatter kept for target_date (and similar date-only fields). */
const formatTargetDate = (dateString?: string) => {
  if (!dateString) return "Not set";
  try {
    return new Date(dateString).toLocaleDateString();
  } catch {
    return "Invalid date";
  }
};

const formatProjectManager = (project: Project) => {
  const staffName = [project.manager_first_name, project.manager_last_name]
    .filter(Boolean)
    .join(" ");
  if (staffName) return staffName;

  const employeeName = [
    project.manager_employee_first_name,
    project.manager_employee_last_name,
  ]
    .filter(Boolean)
    .join(" ");
  if (employeeName) return employeeName;

  return "Unassigned";
};

const getStatusColor = (status?: string) => {
  const colors = {
    active: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
    completed: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
    pending: "bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300",
    inactive: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  };
  return (
    colors[status?.toLowerCase() as keyof typeof colors] ||
    "bg-muted text-muted-foreground"
  );
};

type ViewMode = "list" | "card" | "kanban";

const ProjectCard = ({ project }: { project: Project }) => {
  const managerName = formatProjectManager(project);

  return (
    <Link
      href={`/projects/${project.id.toString()}`}
      className="group block h-full no-underline"
    >
      <Card className="h-full gap-4 py-4 hover:shadow-md transition-shadow">
        <CardHeader className="flex flex-col gap-1.5 space-y-0 px-4 pb-0">
          <CardTitle
            className="min-h-[2.75rem] text-lg leading-snug line-clamp-2"
            title={project.project_name}
          >
            {project.project_name}
          </CardTitle>
          <div className="flex min-h-6 flex-wrap items-center justify-between gap-2">
            <Badge className={getStatusColor(project.status)}>
              {project.status || "No status"}
            </Badge>
            {/* Reserve one text-xs line so hidden/missing labels don't shrink the card. */}
            <span className="inline-flex min-h-4 min-w-0 items-center">
              <TargetDateStatusLabel
                targetDate={project.target_date}
                projectStatus={project.status}
              />
            </span>
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col px-4 pb-4 pt-0">
          <div className="min-h-[2.75rem]">
            <ProjectTaskCompletion
              tasks={project.tasks}
              taskCount={project.task_count}
              completedTaskCount={project.completed_task_count}
              variant="compact"
            />
          </div>
          <div className="mt-auto space-y-2 pt-3 text-sm">
            <div className="flex justify-between gap-2">
              <span className="shrink-0">Tasks:</span>
              <span>{project.tasks?.length ?? project.task_count ?? 0}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="shrink-0">Manager:</span>
              <span className="truncate text-right" title={managerName}>
                {managerName}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="shrink-0">Created:</span>
              <span className="whitespace-nowrap text-right">
                {formatProjectDate(project.created_at)}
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
    </Link>
  );
};

/** When /api/project-statuses is empty */
const FALLBACK_PROJECT_STATUS_COLUMNS: { key: string; label: string }[] = [
  { key: "draft", label: "Draft" },
  { key: "active", label: "Active" },
  { key: "completed", label: "Completed" },
  { key: "archived", label: "Archived" },
];

const ProjectKanbanCard = ({
  project,
  onEdit,
  onDelete,
  onCardClick,
  drag,
}: {
  project: Project;
  onEdit?: () => void;
  onDelete?: () => void;
  onCardClick?: () => void;
  drag?: KanbanDragHandleBindings;
}) => (
  <Card
    className="cursor-pointer border border-border bg-card shadow-none"
    onClick={onCardClick}
  >
    <CardContent className="p-3">
      <div className="flex justify-between items-start mb-2">
        <div className="flex min-w-0 flex-1 items-start gap-1">
          <KanbanDragHandle label="Drag project" {...drag} />
          <h4 className="min-w-0 flex-1 font-semibold text-sm line-clamp-2">
            {project.project_name || "Project"}
          </h4>
        </div>
        <div className="flex gap-1 ml-2 shrink-0">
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
              className="h-6 w-6 p-0 text-red-600"
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          )}
        </div>
      </div>
      <div className="flex justify-between items-center mb-2">
        <Badge className={getStatusColor(project.status)}>
          {project.status || "No status"}
        </Badge>
      </div>
      <div className="text-xs text-muted-foreground space-y-1">
        <ProjectTaskCompletion
          tasks={project.tasks}
          taskCount={project.task_count}
          completedTaskCount={project.completed_task_count}
          variant="compact"
        />
        <div>Target: {formatTargetDate(project.target_date)}</div>
      </div>
    </CardContent>
  </Card>
);

const SortableProjectCard = ({
  project,
  onEdit,
  onDelete,
  onCardClick,
}: {
  project: Project;
  onEdit: () => void;
  onDelete: (project: Project) => void;
  onCardClick: (project: Project) => void;
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: project.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="min-w-0">
      <ProjectKanbanCard
        project={project}
        onEdit={onEdit}
        onDelete={() => onDelete(project)}
        onCardClick={() => {
          if (!isDragging) onCardClick(project);
        }}
        drag={{
          setActivatorNodeRef,
          attributes,
          listeners,
          isDragging,
        }}
      />
    </div>
  );
};

type ProjectBoardState = Record<string, Project[]>;

function buildProjectBoard(
  projects: Project[],
  columnKeys: string[],
): ProjectBoardState {
  const grouped: ProjectBoardState = { other: [] };
  for (const key of columnKeys) grouped[key] = [];

  for (const project of projects) {
    const status = project.status?.toLowerCase() || "other";
    if (grouped[status] !== undefined) {
      grouped[status].push(project);
    } else {
      grouped.other.push(project);
    }
  }

  const dealTime = (p: Project) =>
    new Date(p.updated_at ?? p.created_at).getTime();
  for (const key of Object.keys(grouped)) {
    grouped[key].sort((a, b) => dealTime(b) - dealTime(a));
  }

  return grouped;
}

function findProjectColumn(
  id: UniqueIdentifier,
  board: ProjectBoardState,
  columnIds: string[],
): string | undefined {
  const sid = String(id);
  if (columnIds.includes(sid)) return sid;
  for (const [columnId, columnProjects] of Object.entries(board)) {
    if (columnProjects.some((p) => String(p.id) === sid)) return columnId;
  }
  return undefined;
}

const KanbanColumn = ({
  id,
  label,
  projects,
  statusSubtext,
  onEdit,
  onDelete,
  onCardClick,
}: {
  id: string;
  label: string;
  projects: Project[];
  statusSubtext: string;
  onEdit: (project: Project) => void;
  onDelete: (project: Project) => void;
  onCardClick: (project: Project) => void;
}) => {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex h-full w-72 shrink-0 flex-col overflow-y-auto rounded-none border border-border bg-card md:w-80 xl:min-w-[18rem] xl:flex-1 xl:max-w-sm",
        isOver && "border-primary/50 bg-primary/5",
      )}
    >
      <div className="shrink-0 border-b border-border px-3 py-2">
        <h3 className="text-sm font-medium text-foreground">{label}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">{statusSubtext}</p>
      </div>
      <div className="flex-1 p-2 min-h-0 overflow-y-auto">
        <SortableContext
          id={id}
          items={projects.map((p) => p.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-2 min-h-[80px]">
            {projects.map((project) => (
              <SortableProjectCard
                key={project.id}
                project={project}
                onEdit={() => onEdit(project)}
                onDelete={onDelete}
                onCardClick={onCardClick}
              />
            ))}
            {projects.length === 0 && (
              <div className="border border-dashed border-border py-6 text-center text-sm italic text-muted-foreground">
                Drop here
              </div>
            )}
          </div>
        </SortableContext>
      </div>
    </div>
  );
};

const Projects = () => {
  const router = useRouter();
  const { setTitle } = usePageTitle();
  const { activeOrg } = useOrganization();
  const orgId = activeOrg?.id != null ? Number(activeOrg.id) : 0;

  const {
    data: projectsRes,
    error: projectsErr,
    isLoading: projectsLoading,
    mutate: mutateProjects,
  } = useSWR(
    buildSwrKey("/api/projects", orgId),
    () => projectsApi.getAll(),
    { dedupingInterval: 5000 },
  );

  const { data: statusesRes } = useSWR(
    buildSwrKey("/api/project-statuses", orgId),
    () => projectStatusesApi.getAll(),
    { dedupingInterval: 10000 },
  );

  const [projectsOverride, setProjectsOverride] = useState<Project[] | null>(null);

  useEffect(() => {
    setProjectsOverride(null);
  }, [projectsRes?.data]);

  const projects = projectsOverride ?? (projectsRes?.data ?? []);
  const projectStatuses = statusesRes?.data ?? [];
  const loading = !projectsRes && projectsLoading;
  const error = projectsErr instanceof Error ? projectsErr.message : projectsErr ? String(projectsErr) : null;

  const setProjects = useCallback<React.Dispatch<React.SetStateAction<Project[]>>>(
    (action) => {
      setProjectsOverride((prev) => {
        const base = prev ?? (projectsRes?.data ?? []);
        return typeof action === "function"
          ? (action as (prev: Project[]) => Project[])(base)
          : action;
      });
    },
    [projectsRes?.data],
  );

  const fetchProjects = useCallback(async () => {
    setProjectsOverride(null);
    await mutateProjects();
  }, [mutateProjects]);

  const [selectedProjects, setSelectedProjects] = useState<number[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("projects_view_mode");
      if (saved === "list" || saved === "card" || saved === "kanban") {
        return saved as ViewMode;
      }
    }
    return "card";
  });

  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [createSheetOpen, setCreateSheetOpen] = useState(false);
  const [activeDragProject, setActiveDragProject] = useState<Project | null>(null);
  const [sortConfig, setSortConfig] = useState<{
    key: string;
    direction: "asc" | "desc";
  } | null>(null);

  const statusesSorted = useMemo(() => {
    return [...projectStatuses].sort((a, b) => {
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return a.id - b.id;
    });
  }, [projectStatuses]);

  const statusMetaByName = useMemo(
    () => buildProjectStatusMetaByName(projectStatuses),
    [projectStatuses],
  );

  const handleListSort = (key: string) => {
    setSortConfig((current) => {
      if (current?.key === key) {
        if (current.direction === "asc") {
          return { key, direction: "desc" };
        }
        return null;
      }
      return { key, direction: "asc" };
    });
  };

  const listProjects = useMemo(() => {
    if (!sortConfig) return projects;

    const { key, direction } = sortConfig;
    const dir = direction === "asc" ? 1 : -1;
    return [...projects].sort((a, b) => {
      let cmp = 0;
      if (key === "status") {
        cmp =
          projectStatusPipelineSortKey(a.status, statusMetaByName) -
          projectStatusPipelineSortKey(b.status, statusMetaByName);
      } else if (key === "project_name") {
        cmp = a.project_name
          .toLowerCase()
          .localeCompare(b.project_name.toLowerCase());
      } else if (key === "created_at") {
        cmp =
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      } else if (key === "target_date") {
        const aEmpty = !a.target_date;
        const bEmpty = !b.target_date;
        if (aEmpty && bEmpty) cmp = 0;
        else if (aEmpty) cmp = 1;
        else if (bEmpty) cmp = -1;
        else cmp = a.target_date!.localeCompare(b.target_date!);
      } else if (key === "manager") {
        cmp = formatProjectManager(a)
          .toLowerCase()
          .localeCompare(formatProjectManager(b).toLowerCase());
      }
      if (cmp === 0) return a.id - b.id;
      return cmp * dir;
    });
  }, [projects, sortConfig, statusMetaByName]);

  const renderSortIndicator = (columnKey: string) => {
    const isUserSorted = sortConfig?.key === columnKey;
    const isDefaultStatus =
      !sortConfig && columnKey === "status";
    if (isUserSorted) {
      return sortConfig.direction === "asc" ? (
        <ArrowUp className="h-3 w-3 shrink-0" />
      ) : (
        <ArrowDown className="h-3 w-3 shrink-0" />
      );
    }
    if (isDefaultStatus) {
      return <ArrowUp className="h-3 w-3 shrink-0" />;
    }
    return (
      <ArrowUpDown className="h-3 w-3 shrink-0 opacity-0 group-hover:opacity-30" />
    );
  };

  const toggleProjectSelection = (projectId: number) => {
    setSelectedProjects((prev) =>
      prev.includes(projectId)
        ? prev.filter((id) => id !== projectId)
        : [...prev, projectId],
    );
  };

  const toggleAll = () => {
    if (
      projects.length > 0 &&
      selectedProjects.length === projects.length
    ) {
      setSelectedProjects([]);
    } else {
      setSelectedProjects(projects.map((p) => p.id));
    }
  };

  const allProjectsSelected =
    projects.length > 0 && selectedProjects.length === projects.length;
  const someProjectsSelected =
    selectedProjects.length > 0 && selectedProjects.length < projects.length;
  const headerChecked: boolean | "indeterminate" = allProjectsSelected
    ? true
    : someProjectsSelected
      ? "indeterminate"
      : false;

  const handleBulkDelete = async () => {
    setIsDeleting(true);
    try {
      await Promise.all(selectedProjects.map((id) => projectsApi.delete(id)));

      // Remove deleted projects from list
      setProjects((prev) =>
        prev.filter((p) => !selectedProjects.includes(p.id)),
      );
      setSelectedProjects([]);
      setDeleteDialogOpen(false);
      setProjectsOverride(null);
      await mutateResource("/api/projects");
    } catch (err) {
      console.error("Failed to delete projects:", err);
      // Re-fetch to ensure UI sync
      void fetchProjects();
      alert("Failed to delete some projects. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  // Set page title in header
  useEffect(() => {
    setTitle("Projects");
    // Cleanup: clear title when component unmounts
    return () => setTitle(null);
  }, [setTitle]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("projects_view_mode", viewMode);
    }
  }, [viewMode]);

  const statusColumnKeys = useMemo(() => {
    if (statusesSorted.length > 0) {
      return statusesSorted.map((s) => s.name.toLowerCase());
    }
    return FALLBACK_PROJECT_STATUS_COLUMNS.map((c) => c.key);
  }, [statusesSorted]);

  const kanbanColumns = useMemo(() => {
    const columns =
      statusesSorted.length > 0
        ? statusesSorted.map((s) => ({
            key: s.name.toLowerCase(),
            label: s.name,
          }))
        : [...FALLBACK_PROJECT_STATUS_COLUMNS];

    const hasOther = projects.some((project) => {
      const status = project.status?.toLowerCase() || "other";
      return !statusColumnKeys.includes(status);
    });
    if (hasOther) {
      columns.push({ key: "other", label: "Other" });
    }
    return columns;
  }, [statusesSorted, projects, statusColumnKeys]);

  const columnIds = useMemo(
    () => kanbanColumns.map((c) => c.key),
    [kanbanColumns],
  );

  const [board, setBoard] = useState<ProjectBoardState>(() =>
    buildProjectBoard(projects, statusColumnKeys),
  );
  const boardRef = useRef(board);
  boardRef.current = board;
  const originColumnRef = useRef<string | null>(null);

  useEffect(() => {
    if (activeDragProject != null) return;
    setBoard(buildProjectBoard(projects, statusColumnKeys));
  }, [projects, statusColumnKeys, activeDragProject]);

  const getStatusSubtext = (statusProjects: Project[]) => {
    const count = statusProjects.length;
    return `${count} project${count !== 1 ? "s" : ""}`;
  };

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
  );

  const resolveCanonicalStatus = useCallback(
    (columnKey: string) => {
      const col = statusesSorted.find(
        (s) => s.name.toLowerCase() === columnKey.toLowerCase(),
      );
      return col?.name ?? columnKey;
    },
    [statusesSorted],
  );

  const handleKanbanDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const project = projects.find((p) => p.id === active.id);
    if (!project) return;
    setActiveDragProject(project);
    originColumnRef.current =
      findProjectColumn(active.id, boardRef.current, columnIds) ??
      (project.status?.toLowerCase() || "other");
  };

  const handleKanbanDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    setBoard((prev) => {
      const activeCol = findProjectColumn(active.id, prev, columnIds);
      const overCol = findProjectColumn(over.id, prev, columnIds);
      if (!activeCol || !overCol || activeCol === overCol) return prev;
      if (overCol === "other") return prev;

      const activeItems = [...(prev[activeCol] ?? [])];
      const overItems = [...(prev[overCol] ?? [])];
      const activeIndex = activeItems.findIndex(
        (p) => String(p.id) === String(active.id),
      );
      if (activeIndex < 0) return prev;

      const [moved] = activeItems.splice(activeIndex, 1);
      const overIsColumn = columnIds.includes(String(over.id));
      let newIndex = overIsColumn
        ? overItems.length
        : overItems.findIndex((p) => String(p.id) === String(over.id));
      if (newIndex < 0) newIndex = overItems.length;
      overItems.splice(newIndex, 0, moved);

      return { ...prev, [activeCol]: activeItems, [overCol]: overItems };
    });
  };

  const handleKanbanDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const fromColumn = originColumnRef.current;
    originColumnRef.current = null;

    if (!over || !fromColumn) {
      setActiveDragProject(null);
      return;
    }

    const currentBoard = boardRef.current;
    let toColumn = findProjectColumn(active.id, currentBoard, columnIds);

    if (toColumn === fromColumn && !columnIds.includes(String(over.id))) {
      const list = currentBoard[fromColumn] ?? [];
      const activeIndex = list.findIndex(
        (p) => String(p.id) === String(active.id),
      );
      const overIndex = list.findIndex((p) => String(p.id) === String(over.id));
      if (activeIndex >= 0 && overIndex >= 0 && activeIndex !== overIndex) {
        setBoard((prev) => ({
          ...prev,
          [fromColumn]: arrayMove(
            prev[fromColumn] ?? [],
            activeIndex,
            overIndex,
          ),
        }));
      }
      setActiveDragProject(null);
      return;
    }

    if (!toColumn) {
      toColumn = findProjectColumn(over.id, currentBoard, columnIds);
    }

    setActiveDragProject(null);
    if (!toColumn || toColumn === fromColumn || toColumn === "other") {
      if (toColumn === "other") {
        setBoard(buildProjectBoard(projects, statusColumnKeys));
      }
      return;
    }

    const project =
      projects.find((p) => String(p.id) === String(active.id)) ??
      currentBoard[toColumn]?.find((p) => String(p.id) === String(active.id));
    if (!project) return;

    const newStatusCanonical = resolveCanonicalStatus(toColumn);
    if (
      newStatusCanonical.toLowerCase() ===
      (project.status?.toLowerCase() ?? "")
    ) {
      return;
    }

    const oldStatus = project.status;
    setProjects((prev) =>
      sortProjectsByDefaultOrder(
        prev.map((p) =>
          p.id === project.id ? { ...p, status: newStatusCanonical } : p,
        ),
        projectStatuses,
      ),
    );

    void (async () => {
      try {
        await projectsApi.update(Number(project.id), {
          status: newStatusCanonical,
        });
        void mutateResource("/api/projects");
      } catch (err) {
        setProjects((prev) =>
          sortProjectsByDefaultOrder(
            prev.map((p) =>
              p.id === project.id ? { ...p, status: oldStatus } : p,
            ),
            projectStatuses,
          ),
        );
        console.error("Failed to update project status", err);
      }
    })();
  };

  const handleKanbanDragCancel = () => {
    originColumnRef.current = null;
    setActiveDragProject(null);
    setBoard(buildProjectBoard(projects, statusColumnKeys));
  };

  const renderProjects = () => {
    if (viewMode === "list") {
      return (
        <div className="rounded-md border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[50px]">
                  <Checkbox
                    checked={headerChecked}
                    onCheckedChange={toggleAll}
                    onClick={(e) => e.stopPropagation()}
                    disabled={projects.length === 0}
                    aria-label="Select all projects"
                  />
                </TableHead>
                <TableHead
                  className="group w-[300px] cursor-pointer select-none"
                  onClick={() => handleListSort("project_name")}
                >
                  <div className="flex items-center gap-1">
                    Project Name
                    {renderSortIndicator("project_name")}
                  </div>
                </TableHead>
                <TableHead
                  className="group cursor-pointer select-none"
                  onClick={() => handleListSort("status")}
                >
                  <div className="flex items-center gap-1">
                    Status
                    {renderSortIndicator("status")}
                  </div>
                </TableHead>
                <TableHead>Progress</TableHead>
                <TableHead>Tasks</TableHead>
                <TableHead
                  className="group cursor-pointer select-none"
                  onClick={() => handleListSort("manager")}
                >
                  <div className="flex items-center gap-1">
                    Project Manager
                    {renderSortIndicator("manager")}
                  </div>
                </TableHead>
                <TableHead
                  className="group cursor-pointer select-none"
                  onClick={() => handleListSort("created_at")}
                >
                  <div className="flex items-center gap-1">
                    Created Date
                    {renderSortIndicator("created_at")}
                  </div>
                </TableHead>
                <TableHead
                  className="group cursor-pointer select-none"
                  onClick={() => handleListSort("target_date")}
                >
                  <div className="flex items-center gap-1">
                    Target Date
                    {renderSortIndicator("target_date")}
                  </div>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {listProjects.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center">
                    No projects found.
                  </TableCell>
                </TableRow>
              ) : (
                listProjects.map((project) => (
                  <TableRow
                    key={project.id}
                    className={cn(
                      "cursor-pointer hover:bg-muted/50",
                      selectedProjects.includes(project.id) && "bg-accent",
                    )}
                    onClick={() => router.push(`/projects/${project.id}`)}
                  >
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedProjects.includes(project.id)}
                        onCheckedChange={() =>
                          toggleProjectSelection(project.id)
                        }
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Select ${project.project_name}`}
                      />
                    </TableCell>
                    <TableCell className="font-medium">
                      <Link
                        href={`/projects/${project.id.toString()}`}
                        className="hover:underline"
                      >
                        {project.project_name}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge className={getStatusColor(project.status)}>
                        {project.status || "No status"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <ProjectTaskCompletion
                        tasks={project.tasks}
                        taskCount={project.task_count}
                        completedTaskCount={project.completed_task_count}
                        variant="compact"
                      />
                    </TableCell>
                    <TableCell>
                      {project.tasks?.length ?? project.task_count ?? 0}
                    </TableCell>
                    <TableCell>{formatProjectManager(project)}</TableCell>
                    <TableCell>{formatProjectDate(project.created_at)}</TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <span className="whitespace-nowrap">
                          {formatTargetDate(project.target_date)}
                        </span>
                        <TargetDateStatusLabel
                          targetDate={project.target_date}
                          projectStatus={project.status}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      );
    }

    if (viewMode === "kanban") {
      return (
        <div className="flex h-full min-h-[320px] flex-col overflow-hidden rounded-md border border-border bg-card">
          <div className="flex flex-1 min-h-0 overflow-x-auto border-t">
            <DndContext
              sensors={sensors}
              collisionDetection={closestCorners}
              onDragStart={handleKanbanDragStart}
              onDragOver={handleKanbanDragOver}
              onDragEnd={handleKanbanDragEnd}
              onDragCancel={handleKanbanDragCancel}
            >
              <div className="flex h-full py-0">
                {kanbanColumns.map((column) => {
                  const statusProjects = board[column.key] || [];
                  return (
                    <KanbanColumn
                      key={column.key}
                      id={column.key}
                      label={column.label}
                      projects={statusProjects}
                      statusSubtext={getStatusSubtext(statusProjects)}
                      onEdit={(project) =>
                        router.push(`/projects/${project.id}`)}
                      onDelete={(project) => {
                        setSelectedProjects([project.id]);
                        setDeleteDialogOpen(true);
                      }}
                      onCardClick={(project) =>
                        router.push(`/projects/${project.id}`)}
                    />
                  );
                })}
              </div>
              <DragOverlay>
                {activeDragProject ? (
                  <ProjectKanbanCard project={activeDragProject} />
                ) : null}
              </DragOverlay>
            </DndContext>
          </div>
        </div>
      );
    }

    // Card view (default)
    return (
      <div className="grid auto-rows-fr grid-cols-1 items-stretch gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {projects.map((project) => (
          <ProjectCard key={project.id} project={project} />
        ))}
      </div>
    );
  };

  return (
    <PageShell fill className="bg-background text-foreground">
        <div className="mb-6 flex shrink-0 items-center justify-between">
          <div>
            <p className="text-muted-foreground">{projects.length} projects</p>
          </div>
          <div className="flex items-center gap-2">
            {viewMode === "list" && selectedProjects.length > 0 && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setDeleteDialogOpen(true)}
                disabled={isDeleting}
                aria-label={`Delete ${selectedProjects.length} selected project${selectedProjects.length === 1 ? "" : "s"}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
            <ButtonGroup orientation="horizontal">
              <Button
                variant={viewMode === "list" ? "default" : "outline"}
                size="sm"
                onClick={() => setViewMode("list")}
                aria-label="List view"
              >
                <Menu className="h-4 w-4" />
              </Button>
              <Button
                variant={viewMode === "card" ? "default" : "outline"}
                size="sm"
                onClick={() => setViewMode("card")}
                aria-label="Card view"
              >
                <LayoutGrid className="h-4 w-4" />
              </Button>
              <Button
                variant={viewMode === "kanban" ? "default" : "outline"}
                size="sm"
                onClick={() => setViewMode("kanban")}
                aria-label="Kanban view"
              >
                <Columns3 className="h-4 w-4" />
              </Button>
            </ButtonGroup>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCreateSheetOpen(true)}
            >
              <Plus className="h-4 w-4 mr-1" /> New Project
            </Button>
          </div>
        </div>

        <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete projects</DialogTitle>
              <DialogDescription>
                Are you sure you want to delete {selectedProjects.length}{" "}
                selected items? This action cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setDeleteDialogOpen(false)}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleBulkDelete}
                disabled={isDeleting}
              >
                {isDeleting ? "Deleting..." : "Delete"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ProjectFormSheet
          open={createSheetOpen}
          onOpenChange={setCreateSheetOpen}
          onSuccess={() => {
            setProjectsOverride(null);
            void mutateProjects();
          }}
        />

        {loading && <div className="text-center py-8">Loading...</div>}
        {error && <div className="text-red-600 text-center py-8">{error}</div>}

        {!loading &&
          !error &&
          (projects.length === 0 ? (
            <div className="text-center py-16">
              <h3 className="text-xl mb-2">No projects yet</h3>
              <p className="text-muted-foreground">Create your first project above.</p>
            </div>
          ) : (
            <div
              className={cn(
                "min-h-0",
                viewMode === "kanban" && "flex flex-1 flex-col",
              )}
            >
              {renderProjects()}
            </div>
          ))}
    </PageShell>
  );
};

export default Projects;
