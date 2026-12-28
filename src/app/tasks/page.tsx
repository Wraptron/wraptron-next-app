"use client";

import React, {
  forwardRef,
  memo,
  startTransition,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  employeesApi,
  projectsApi,
  taskStatusesApi,
  tasksApi,
  WORKFLOW_CATEGORY_LABELS,
  WORKFLOW_CATEGORY_ORDER,
  type BoardTask,
  type Employee,
  type TaskStatus,
  type WorkflowCategory,
} from "@/lib/api";
import { useAuth } from "@/contexts/auth-context";
import { useOrganization } from "@/contexts/organization-context";
import useSWR from "swr";
import { buildSwrKey, mutateResource } from "@/lib/swr";
import { usePageTitle } from "@/contexts/page-title-context";
import {
  CollectionKanbanView,
  KanbanDragHandle,
  type CollectionKanbanColumn,
} from "@/components/collection-kanban-view";
import {
  CollectionView,
  type CollectionColumn,
  type CollectionItem,
} from "@/components/collection-view";
import {
  CollectionPageToolbar,
  useCollectionViewMode,
  type CollectionViewMode,
} from "@/components/collection-page-toolbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  TaskListInlineTitleInput,
  TaskListInlineAddRow,
  hasInlineTaskDraft,
  inlineAddRowClassName,
  listInlineSelectClassName,
  TASK_PRIORITY_OPTIONS,
} from "@/components/task-list-add-row";
import { TaskAssigneeAvatarSelect } from "@/components/task-assignee-avatar-select";
import {
  TableCell,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  isTaskOverdue,
  isTaskUnassigned,
  isTaskNoDeadline,
} from "@/lib/filter-tasks-client-side";
import { TASK_TABLE_COLUMN_LABELS } from "@/lib/task-table-columns";
import {
  ORG_TASKS_COL_WIDTHS_KEY,
  ORG_TASKS_DEFAULT_COL_WIDTHS,
  useIsBelowSm,
} from "@/lib/resizable-table-columns";
import {
  buildStatusMetaByName,
  compareTasksByDefaultOrder,
  statusWorkflowSortKey,
} from "@/lib/task-list-order";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  AlertTriangle,
  Check,
  ChevronsUpDown,
  Copy,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  Loader2,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";

/** Exclude from the inline create project picker (case-insensitive, trimmed). */
const ARCHIVED_PROJECT_STATUS = "Archived";
const INLINE_PROJECT_SEARCH_THRESHOLD = 8;
/** Keep /tasks project list warm; opening the picker must not wait on network. */
const PROJECTS_SWR_DEDUPE_MS = 5 * 60 * 1000;

type ProjectPickerOption = {
  id: number;
  key?: string;
  name: string;
  status: string;
  project_manager_employee_id?: number | null;
};

type InlineProjectPickerHandle = {
  openAndFocus: () => void;
};

function isArchivedProjectStatus(status: string): boolean {
  return status.trim().toLowerCase() === ARCHIVED_PROJECT_STATUS.toLowerCase();
}

function projectOptionLabel(project: ProjectPickerOption): string {
  const key = project.key?.trim();
  return key ? `${key} - ${project.name}` : project.name;
}

function projectCompactLabel(project: ProjectPickerOption): string {
  return project.key?.trim() || project.name;
}

const InlineProjectPicker = memo(
  forwardRef<
    InlineProjectPickerHandle,
    {
      value: string;
      projects: ProjectPickerOption[];
      loading?: boolean;
      invalid: boolean;
      onChange: (projectId: string) => void;
      /** Mobile: fixed ~110px trigger showing project key only. */
      compact?: boolean;
    }
  >(function InlineProjectPicker(
    {
      value,
      projects,
      loading = false,
      invalid,
      onChange,
      compact = false,
    },
    ref,
  ) {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const selected = useMemo(
      () => projects.find((project) => String(project.id) === value) ?? null,
      [projects, value],
    );
    const searchable = projects.length > INLINE_PROJECT_SEARCH_THRESHOLD;
    const optionLabels = useMemo(
      () =>
        projects.map((project) => ({
          project,
          label: projectOptionLabel(project),
        })),
      [projects],
    );

    useImperativeHandle(ref, () => ({
      openAndFocus: () => {
        setOpen(true);
        requestAnimationFrame(() => {
          triggerRef.current?.focus();
        });
      },
    }));

    const stop = (event: React.SyntheticEvent) => {
      event.stopPropagation();
    };
    const triggerClassName = cn(
      listInlineSelectClassName,
      "normal-case",
      compact ? "w-[110px] shrink-0" : "w-full max-w-full min-w-0",
      invalid && "border-destructive",
    );
    const triggerLabel = selected ? (
      <span className="truncate">
        {compact
          ? projectCompactLabel(selected)
          : projectOptionLabel(selected)}
      </span>
    ) : (
      <span className="truncate text-muted-foreground">
        {compact ? "Project" : "Select project"}
      </span>
    );

    const listBody = !open ? null : loading ? (
      <div className="px-3 py-2 text-xs text-muted-foreground">
        Loading projects…
      </div>
    ) : searchable ? (
      <Command>
        <CommandInput placeholder="Search projects…" />
        <CommandList>
          <CommandEmpty>No project found.</CommandEmpty>
          <CommandGroup>
            {optionLabels.map(({ project, label }) => (
              <CommandItem
                key={project.id}
                value={`${label} ${project.id}`}
                onSelect={() => {
                  onChange(String(project.id));
                  setOpen(false);
                }}
              >
                <span className="truncate">{label}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    ) : (
      <div className="max-h-64 overflow-y-auto py-1">
        {optionLabels.map(({ project, label }) => (
          <button
            key={project.id}
            type="button"
            className={cn(
              "flex w-full cursor-pointer items-center px-2 py-1.5 text-left text-xs outline-none hover:bg-accent",
              String(project.id) === value && "bg-accent",
            )}
            onClick={() => {
              onChange(String(project.id));
              setOpen(false);
            }}
          >
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>
    );

    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            ref={triggerRef}
            role="combobox"
            aria-expanded={open}
            aria-invalid={invalid || undefined}
            aria-label="Select project"
            className={cn(
              triggerClassName,
              "flex items-center justify-between gap-1 text-left",
            )}
            onClick={stop}
            onPointerDown={stop}
          >
            {triggerLabel}
            <ChevronsUpDown className="h-3 w-3 shrink-0 opacity-50" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          className="w-[var(--radix-popover-trigger-width)] min-w-[220px] p-0 duration-0 data-[state=open]:animate-none data-[state=closed]:animate-none"
          align="start"
          onClick={stop}
          onPointerDown={stop}
        >
          {listBody}
        </PopoverContent>
      </Popover>
    );
  }),
);
InlineProjectPicker.displayName = "InlineProjectPicker";

/** Client-side mirror of the server's category transition rules (UX only —
 * the API enforces them regardless). */
function canMove(
  role: string | undefined,
  from: WorkflowCategory,
  to: WorkflowCategory,
): { allowed: boolean; reason?: string } {
  if (from === to) return { allowed: true };
  if (from === "review" && to === "done") {
    return { allowed: true };
  }
  const r = (role ?? "").toLowerCase();
  if (r === "admin") return { allowed: true };
  if (r !== "staff") return { allowed: false, reason: "Staff access required" };
  if (from === "done" || to === "done") {
    return {
      allowed: false,
      reason: "Only admins or designated approvers can move tasks into or out of Done",
    };
  }
  if (
    Math.abs(WORKFLOW_CATEGORY_ORDER[to] - WORKFLOW_CATEGORY_ORDER[from]) !== 1
  ) {
    return {
      allowed: false,
      reason: "Staff can only move tasks one step at a time",
    };
  }
  return { allowed: true };
}

function toDateInputValue(value?: string | null): string {
  if (!value) return "";
  return value.slice(0, 10);
}

const PR_STATE_META: Record<
  string,
  { icon: React.ReactNode; className: string }
> = {
  open: {
    icon: <GitPullRequest className="h-3 w-3" />,
    className:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  },
  merged: {
    icon: <GitMerge className="h-3 w-3" />,
    className:
      "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300",
  },
  closed: {
    icon: <GitPullRequestClosed className="h-3 w-3" />,
    className: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
  },
};

function CopyBranchButton({
  task,
  onTaken,
}: {
  task: BoardTask;
  onTaken: (message: string) => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const result = await tasksApi.take(task.id);
      void mutateResource("/api/tasks");
      if (result.branch_name) {
        await navigator.clipboard.writeText(result.branch_name);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      const parts = [`Copied ${result.branch_name}`];
      if (result.assigned) parts.push("assigned to you");
      if (result.moved) parts.push("moved to In Progress");
      onTaken(parts.join(" · "));
    } catch (err) {
      onTaken(err instanceof Error ? err.message : "Failed to copy branch");
    }
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      className="h-6 w-6 shrink-0 text-muted-foreground hover:text-foreground"
      onClick={handleCopy}
      title="Copy branch name (takes the task)"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
    </Button>
  );
}

function TaskBoardCard({
  task,
  onTaken,
  interactive = "drag",
  onClick,
}: {
  task: BoardTask;
  onTaken: (message: string) => void;
  interactive?: "drag" | "click";
  onClick?: () => void;
}) {
  const prMeta = task.latest_pr_state
    ? PR_STATE_META[task.latest_pr_state]
    : null;

  return (
    <div
      role={interactive === "click" ? "button" : undefined}
      tabIndex={interactive === "click" ? 0 : undefined}
      onClick={interactive === "click" ? onClick : undefined}
      onKeyDown={
        interactive === "click"
          ? (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onClick?.();
            }
          }
          : undefined
      }
      className={cn(
        "rounded-lg border border-border bg-card p-3 shadow-none",
        interactive === "drag" && "cursor-pointer",
        interactive === "click" &&
        "cursor-pointer transition-colors hover:bg-muted/40",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-1">
          {interactive === "drag" ? <KanbanDragHandle label="Drag task" /> : null}
          <span className="text-xs font-medium text-muted-foreground">
            {task.display_key}
          </span>
        </div>
        <CopyBranchButton task={task} onTaken={onTaken} />
      </div>
      <h4 className="mt-1 line-clamp-2 text-sm font-semibold text-foreground">
        {task.title}
      </h4>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" className="text-[10px]">
          {task.project_name}
        </Badge>
        {task.priority && (
          <Badge variant="secondary" className="text-[10px] capitalize">
            {task.priority}
          </Badge>
        )}
        {interactive === "click" && (
          <Badge variant="outline" className="text-[10px] capitalize">
            {task.status.replace(/_/g, " ")}
          </Badge>
        )}
        {prMeta && task.pr_count > 0 && (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${prMeta.className}`}
          >
            {prMeta.icon}
            {task.pr_count > 1 ? task.pr_count : task.latest_pr_state}
          </span>
        )}
        {task.assignee_name && (
          <span className="ml-auto truncate text-[10px] text-muted-foreground">
            {task.assignee_name}
          </span>
        )}
      </div>
    </div>
  );
}

export default function TasksBoardPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const overdueParam = searchParams.get("overdue") === "true";
  const unassignedParam = searchParams.get("unassigned") === "true";
  const noDeadlineParam = searchParams.get("no_deadline") === "true";

  const { user } = useAuth();
  const { activeOrg } = useOrganization();
  const orgId = activeOrg?.id != null ? Number(activeOrg.id) : 0;
  const { setTitle } = usePageTitle();
  const [viewMode, setViewMode] = useCollectionViewMode(
    "tasks_view_mode",
    "kanban",
  );

  const [notice, setNotice] = useState<string | null>(null);

  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [myTasksOnly, setMyTasksOnly] = useState(false);
  const [overdueOnly, setOverdueOnly] = useState(overdueParam);
  const [unassignedOnly, setUnassignedOnly] = useState(unassignedParam);
  const [noDeadlineOnly, setNoDeadlineOnly] = useState(noDeadlineParam);

  useEffect(() => {
    if (searchParams.has("overdue")) {
      setOverdueOnly(searchParams.get("overdue") === "true");
    }
    if (searchParams.has("unassigned")) {
      setUnassignedOnly(searchParams.get("unassigned") === "true");
    }
    if (searchParams.has("no_deadline")) {
      setNoDeadlineOnly(searchParams.get("no_deadline") === "true");
    }
  }, [searchParams]);

  const handleOverdueChange = useCallback(
    (checked: boolean) => {
      setOverdueOnly(checked);
      const params = new URLSearchParams(searchParams.toString());
      if (checked) {
        params.set("overdue", "true");
      } else {
        params.delete("overdue");
      }
      const queryString = params.toString();
      router.replace(queryString ? `/tasks?${queryString}` : "/tasks", {
        scroll: false,
      });
    },
    [router, searchParams],
  );

  const [updatingTaskIds, setUpdatingTaskIds] = useState<Record<number, boolean>>(
    {},
  );
  const [selectedTaskIds, setSelectedTaskIds] = useState<number[]>([]);
  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [inlineAddActive, setInlineAddActive] = useState(false);
  const [inlineTitle, setInlineTitle] = useState("");
  const [inlineProject, setInlineProject] = useState("");
  const [inlineProjectInvalid, setInlineProjectInvalid] = useState(false);
  const [inlineAssignee, setInlineAssignee] = useState("unassigned");
  const [inlineApprover, setInlineApprover] = useState("unassigned");
  const [inlineDeadline, setInlineDeadline] = useState("");
  const [inlinePriority, setInlinePriority] = useState("medium");
  const createInFlightRef = useRef(false);
  const inlineProjectPickerRef = useRef<InlineProjectPickerHandle>(null);
  const isBelowSm = useIsBelowSm();

  useEffect(() => {
    setSelectedTaskIds([]);
  }, [projectFilter, assigneeFilter, search, myTasksOnly, overdueOnly]);

  useEffect(() => {
    setTitle("Tasks");
    return () => setTitle(null);
  }, [setTitle]);

  const [tasksOverride, setTasksOverride] = useState<BoardTask[] | null>(null);

  const boardFilterParams = useMemo(() => {
    const filters: Parameters<typeof tasksApi.board>[0] = {};
    if (projectFilter !== "all") filters.project_id = parseInt(projectFilter);
    if (assigneeFilter !== "all") {
      filters.assigned_employee_id = parseInt(assigneeFilter);
    }
    return filters;
  }, [projectFilter, assigneeFilter]);

  const boardKey = useMemo(() => {
    const q = new URLSearchParams();
    if (boardFilterParams.project_id != null) {
      q.set("project_id", String(boardFilterParams.project_id));
    }
    if (boardFilterParams.assigned_employee_id != null) {
      q.set("assigned_employee_id", String(boardFilterParams.assigned_employee_id));
    }
    return buildSwrKey(`/api/tasks/board?${q.toString()}`, orgId);
  }, [boardFilterParams, orgId]);

  const {
    data: boardRes,
    error: boardErr,
    isLoading: boardLoading,
    mutate: mutateBoard,
  } = useSWR(boardKey, () => tasksApi.board(boardFilterParams), {
    dedupingInterval: 5000,
    keepPreviousData: true,
    revalidateOnFocus: false,
  });

  /** Patches in flight — keep local override so a board refetch cannot blank the table. */
  const patchInFlightRef = useRef(0);

  const { data: statusesRes } = useSWR(
    buildSwrKey("/api/task-statuses", orgId),
    () => taskStatusesApi.getAll(),
    { dedupingInterval: 10000 },
  );

  const { data: projectsRes, isLoading: projectsLoading } = useSWR(
    buildSwrKey("/api/projects?limit=500", orgId),
    () => projectsApi.getAll({ limit: 500 }),
    {
      dedupingInterval: PROJECTS_SWR_DEDUPE_MS,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    },
  );

  const { data: employeesRes } = useSWR(
    buildSwrKey("/api/employees?employment_status=active&limit=500", orgId),
    () => employeesApi.getAll({ employment_status: "active", limit: 500 }),
    { dedupingInterval: 10000 },
  );

  // Sync override away once SWR has real board data — but never while a patch
  // is in flight, and never when board data is missing (would flash empty rows).
  useEffect(() => {
    if (!boardRes?.data) return;
    if (patchInFlightRef.current > 0) return;
    setTasksOverride(null);
  }, [boardRes?.data]);

  const tasks = tasksOverride ?? (boardRes?.data ?? []);
  const boardDataRef = useRef<BoardTask[]>(boardRes?.data ?? []);
  boardDataRef.current = boardRes?.data ?? [];
  const statuses = statusesRes?.data ?? [];
  const employees = employeesRes?.data ?? [];

  /** Slim in-memory list for pickers/filters — drop full project row payloads. */
  const projectOptions = useMemo<ProjectPickerOption[]>(() => {
    return (projectsRes?.data ?? []).map((project) => ({
      id: project.id,
      key: project.key,
      name: project.project_name,
      status: project.status,
      project_manager_employee_id: project.project_manager_employee_id ?? null,
    }));
  }, [projectsRes?.data]);

  const creatableProjects = useMemo(() => {
    return projectOptions
      .filter((project) => !isArchivedProjectStatus(project.status))
      .slice()
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, {
          sensitivity: "base",
        }),
      );
  }, [projectOptions]);

  const filterInlineProjectId = useMemo(() => {
    if (projectFilter === "all") return "";
    return creatableProjects.some((project) => String(project.id) === projectFilter)
      ? projectFilter
      : "";
  }, [creatableProjects, projectFilter]);

  // First board load only — never blank the table for status/project/employee
  // revalidation or for an in-flight inline patch.
  const loading = !boardRes && boardLoading && tasksOverride == null;

  const setTasks = useCallback<React.Dispatch<React.SetStateAction<BoardTask[]>>>(
    (action) => {
      setTasksOverride((prev) => {
        const base = prev ?? boardDataRef.current;
        return typeof action === "function"
          ? (action as (prev: BoardTask[]) => BoardTask[])(base)
          : action;
      });
    },
    [],
  );

  const loadTasks = useCallback(async () => {
    setTasksOverride(null);
    await mutateBoard();
  }, [mutateBoard]);

  const myEmployeeId = useMemo(() => {
    if (!user) return null;
    const me = employees.find(
      (e) => e.email?.toLowerCase() === user.email.toLowerCase(),
    );
    return me?.id ?? null;
  }, [employees, user]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const orderedStatuses = useMemo(
    () =>
      [...statuses].sort(
        (a, b) =>
          WORKFLOW_CATEGORY_ORDER[a.category] -
          WORKFLOW_CATEGORY_ORDER[b.category] ||
          a.sort_order - b.sort_order ||
          a.id - b.id,
      ),
    [statuses],
  );

  const visibleTasks = useMemo(() => {
    let result = tasks;
    if (myTasksOnly && myEmployeeId != null) {
      result = result.filter((t) => t.assigned_employee_id === myEmployeeId);
    }
    if (overdueOnly) {
      result = result.filter(isTaskOverdue);
    }
    if (unassignedOnly) {
      result = result.filter(isTaskUnassigned);
    }
    if (noDeadlineOnly) {
      result = result.filter(isTaskNoDeadline);
    }
    const query = search.trim().toLowerCase();
    if (query) {
      result = result.filter(
        (t) =>
          t.title.toLowerCase().includes(query) ||
          t.display_key.toLowerCase().includes(query) ||
          (t.project_name?.toLowerCase().includes(query) ?? false),
      );
    }
    return result;
  }, [
    tasks,
    myTasksOnly,
    myEmployeeId,
    overdueOnly,
    unassignedOnly,
    noDeadlineOnly,
    search,
  ]);

  const tasksById = useMemo(() => {
    const map = new Map<number, BoardTask>();
    for (const t of visibleTasks) map.set(t.id, t);
    return map;
  }, [visibleTasks]);

  const kanbanColumns: CollectionKanbanColumn[] = useMemo(
    () =>
      orderedStatuses.map((s) => ({
        id: s.name,
        label: (
          <span className="flex items-center gap-2 capitalize">
            {s.name.replace(/_/g, " ")}
            <span className="text-xs font-normal text-muted-foreground">
              {WORKFLOW_CATEGORY_LABELS[s.category]}
            </span>
          </span>
        ),
      })),
    [orderedStatuses],
  );

  const items: CollectionItem[] = useMemo(
    () =>
      visibleTasks.map((t) => ({
        id: t.id,
        title: t.title,
        description: null,
        meta: null,
      })),
    [visibleTasks],
  );

  const statusByName = useMemo(() => {
    const map = new Map<string, TaskStatus>();
    for (const s of statuses) map.set(s.name.toLowerCase(), s);
    return map;
  }, [statuses]);

  const employeeOptions = useMemo(
    () =>
      employees.map((employee) => ({
        id: employee.id,
        label: `${employee.first_name} ${employee.last_name}`.trim(),
      })),
    [employees],
  );

  const getAssigneeOptionsForTask = useCallback(
    (task: BoardTask) => {
      if (
        task.assigned_employee_id != null &&
        !employeeOptions.some((option) => option.id === task.assigned_employee_id)
      ) {
        return [
          {
            id: task.assigned_employee_id,
            label:
              task.assignee_name?.trim() ||
              `Employee #${task.assigned_employee_id}`,
          },
          ...employeeOptions,
        ];
      }
      return employeeOptions;
    },
    [employeeOptions],
  );

  const taskHref = useCallback(
    (item: CollectionItem) => {
      const task = tasksById.get(Number(item.id));
      return task ? `/tasks/${task.display_key}` : undefined;
    },
    [tasksById],
  );

  const onTaken = useCallback(
    (message: string) => {
      setNotice(message);
      void loadTasks();
    },
    [loadTasks],
  );

  const getApproverOptionsForTask = useCallback(
    (task: BoardTask) => {
      if (
        task.approver_employee_id != null &&
        !employeeOptions.some((option) => option.id === task.approver_employee_id)
      ) {
        return [
          {
            id: task.approver_employee_id,
            label:
              task.approver_name?.trim() ||
              `Employee #${task.approver_employee_id}`,
          },
          ...employeeOptions,
        ];
      }
      return employeeOptions;
    },
    [employeeOptions],
  );

  const reorderTasks = useCallback(
    (list: BoardTask[]) => {
      const meta = buildStatusMetaByName(statuses);
      return [...list].sort((a, b) => compareTasksByDefaultOrder(a, b, meta));
    },
    [statuses],
  );

  const patchTask = useCallback(
    async (
      task: BoardTask,
      changes: Partial<
        Pick<
          BoardTask,
          | "status"
          | "category"
          | "assigned_employee_id"
          | "assignee_name"
          | "approver_employee_id"
          | "approver_name"
          | "end_date"
          | "priority"
        >
      >,
      payload: {
        status?: string;
        assigned_employee_id?: number | null;
        approver_employee_id?: number | null;
        end_date?: string | null;
        priority?: string;
      },
      errorMessage: string,
    ) => {
      const previous = task;
      patchInFlightRef.current += 1;
      setUpdatingTaskIds((prev) => ({ ...prev, [task.id]: true }));
      setTasks((prev) =>
        reorderTasks(
          prev.map((current) =>
            current.id === task.id ? { ...current, ...changes } : current,
          ),
        ),
      );
      try {
        const updated = await tasksApi.update(task.id, payload);
        const mergeTask = (list: BoardTask[]) =>
          reorderTasks(
            list.map((current) =>
              current.id === task.id ? { ...current, ...updated } : current,
            ),
          );
        setTasks((prev) => mergeTask(prev));
        // In-place cache update only — no full-list refetch (avoids blank flash).
        await mutateBoard(
          (current) => {
            if (!current?.data) return current;
            return { ...current, data: mergeTask(current.data) };
          },
          { revalidate: false, populateCache: true },
        );
      } catch (err) {
        setTasks((prev) =>
          reorderTasks(
            prev.map((current) =>
              current.id === previous.id ? previous : current,
            ),
          ),
        );
        setNotice(err instanceof Error ? err.message : errorMessage);
      } finally {
        patchInFlightRef.current = Math.max(0, patchInFlightRef.current - 1);
        setUpdatingTaskIds((prev) => {
          const next = { ...prev };
          delete next[task.id];
          return next;
        });
        if (patchInFlightRef.current === 0) {
          setTasksOverride(null);
        }
      }
    },
    [mutateBoard, reorderTasks, setTasks],
  );

  const handleInlineStatusChange = useCallback(
    async (task: BoardTask, statusName: string) => {
      if (statusName === task.status) return;
      const toStatus = statusByName.get(statusName.toLowerCase());
      if (!toStatus) return;
      const fromCategory = task.category ?? "backlog";
      const check = canMove(user?.role, fromCategory, toStatus.category);
      if (!check.allowed) {
        setNotice(check.reason ?? "Status change not allowed");
        return;
      }
      await patchTask(
        task,
        { status: toStatus.name, category: toStatus.category },
        { status: toStatus.name },
        "Status change failed",
      );
    },
    [patchTask, setNotice, statusByName, user?.role],
  );

  const handleInlineAssigneeChange = useCallback(
    async (task: BoardTask, value: string) => {
      const assignedEmployeeId = value === "unassigned" ? null : parseInt(value, 10);
      if (value !== "unassigned" && Number.isNaN(assignedEmployeeId)) return;
      if (assignedEmployeeId === task.assigned_employee_id) return;
      const nextAssigneeName =
        assignedEmployeeId == null
          ? null
          : employeeOptions.find((option) => option.id === assignedEmployeeId)
            ?.label ?? null;
      await patchTask(
        task,
        { assigned_employee_id: assignedEmployeeId, assignee_name: nextAssigneeName },
        { assigned_employee_id: assignedEmployeeId },
        "Failed to update assignee",
      );
    },
    [employeeOptions, patchTask],
  );

  const handleInlineApproverChange = useCallback(
    async (task: BoardTask, value: string) => {
      const approverEmployeeId = value === "unassigned" ? null : parseInt(value, 10);
      if (value !== "unassigned" && Number.isNaN(approverEmployeeId)) return;
      if (approverEmployeeId === task.approver_employee_id) return;
      const nextApproverName =
        approverEmployeeId == null
          ? null
          : employeeOptions.find((option) => option.id === approverEmployeeId)
            ?.label ?? null;
      await patchTask(
        task,
        { approver_employee_id: approverEmployeeId, approver_name: nextApproverName },
        { approver_employee_id: approverEmployeeId },
        "Failed to update approver",
      );
    },
    [employeeOptions, patchTask],
  );

  const handleInlineDeadlineChange = useCallback(
    async (task: BoardTask, value: string) => {
      const nextDeadline = value || null;
      const currentValue = toDateInputValue(task.end_date);
      if (nextDeadline === currentValue) return;
      await patchTask(
        task,
        { end_date: nextDeadline },
        { end_date: nextDeadline },
        "Failed to update deadline",
      );
    },
    [patchTask],
  );

  const handleInlinePriorityChange = useCallback(
    async (task: BoardTask, value: string) => {
      const currentPriority = task.priority ?? "medium";
      if (value === currentPriority) return;
      await patchTask(
        task,
        { priority: value },
        { priority: value },
        "Failed to update priority",
      );
    },
    [patchTask],
  );

  const groupBy = useCallback(
    (item: CollectionItem) => {
      const task = tasksById.get(Number(item.id));
      return task?.status ?? orderedStatuses[0]?.name ?? "backlog";
    },
    [tasksById, orderedStatuses],
  );

  const renderKanbanCard = useCallback(
    (item: CollectionItem) => {
      const task = tasksById.get(Number(item.id));
      if (!task) return null;
      return (
        <TaskBoardCard task={task} onTaken={onTaken} interactive="drag" />
      );
    },
    [tasksById, onTaken],
  );

  // Visible list columns: key · title · project · status · priority · assignee · approver · due.
  const listColumns: CollectionColumn[] = useMemo(
    () => [
      {
        id: "key",
        header: TASK_TABLE_COLUMN_LABELS.key,
        className:
          "w-[100px] whitespace-nowrap overflow-hidden !pl-2",
        headerClassName: "w-[100px] !pl-2",
        sortValue: (item) => tasksById.get(Number(item.id))?.display_key ?? "",
        cell: (item) => {
          const task = tasksById.get(Number(item.id));
          return (
            <span className="block whitespace-nowrap font-mono text-xs text-muted-foreground">
              {task?.display_key ?? "—"}
            </span>
          );
        },
      },
      {
        id: "title",
        header: TASK_TABLE_COLUMN_LABELS.title,
        className: "max-w-0 w-full",
        headerClassName: "w-full",
        sortValue: (item) => tasksById.get(Number(item.id))?.title ?? "",
        cell: (item) => {
          const task = tasksById.get(Number(item.id));
          const title = task?.title ?? "—";
          return (
            <span className="block truncate font-medium text-foreground" title={title}>
              {title}
            </span>
          );
        },
      },
      {
        id: "project",
        header: TASK_TABLE_COLUMN_LABELS.project,
        className:
          "hidden sm:table-cell w-[156px] whitespace-nowrap overflow-hidden",
        headerClassName: "hidden sm:table-cell w-[156px]",
        sortValue: (item) =>
          tasksById.get(Number(item.id))?.project_name ?? "",
        cell: (item) => {
          const task = tasksById.get(Number(item.id));
          if (!task) return "—";
          const name = task.project_name?.trim() || "—";
          const key = task.project_key?.trim();
          const titleAttr = key ? `${key} - ${name}` : name;
          return (
            <span
              className="block truncate whitespace-nowrap"
              title={titleAttr}
            >
              {key ? (
                <>
                  <span className="mr-1 inline-block rounded bg-muted px-1 py-px font-mono text-[10px] leading-none text-muted-foreground align-middle">
                    {key}
                  </span>
                  {name}
                </>
              ) : (
                name
              )}
            </span>
          );
        },
      },
      {
        id: "status",
        header: TASK_TABLE_COLUMN_LABELS.status,
        className: "w-[104px] sm:w-[140px] whitespace-nowrap overflow-hidden",
        headerClassName: "w-[104px] sm:w-[140px]",
        sortValue: (item) => {
          const task = tasksById.get(Number(item.id));
          if (!task) return Number.MAX_SAFE_INTEGER;
          return statusWorkflowSortKey(task.status, statusByName);
        },
        cell: (item) => {
          const task = tasksById.get(Number(item.id));
          if (!task) return "—";
          const isUpdating = !!updatingTaskIds[task.id];
          const isPending = task.id < 0;
          return (
            <div onClick={(e) => e.stopPropagation()} className="shrink-0">
              <select
                value={task.status}
                onChange={(event) =>
                  void handleInlineStatusChange(task, event.target.value)
                }
                disabled={isUpdating || isPending}
                className={cn(
                  listInlineSelectClassName,
                  "w-[96px] sm:w-[120px] max-w-full text-xs",
                )}
                aria-label={`Status for ${task.display_key}`}
              >
                {orderedStatuses.map((status) => (
                  <option key={status.id} value={status.name}>
                    {status.name.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </div>
          );
        },
      },
      {
        id: "priority",
        header: TASK_TABLE_COLUMN_LABELS.priority,
        className:
          "hidden sm:table-cell w-[100px] whitespace-nowrap overflow-hidden",
        headerClassName: "hidden sm:table-cell w-[100px]",
        sortValue: (item) => tasksById.get(Number(item.id))?.priority ?? "",
        cell: (item) => {
          const task = tasksById.get(Number(item.id));
          if (!task) return "—";
          const isUpdating = !!updatingTaskIds[task.id];
          const isPending = task.id < 0;
          return (
            <div onClick={(e) => e.stopPropagation()} className="shrink-0">
              <select
                value={task.priority ?? "medium"}
                onChange={(event) =>
                  void handleInlinePriorityChange(task, event.target.value)
                }
                disabled={isUpdating || isPending}
                className={cn(listInlineSelectClassName, "w-[90px] text-xs")}
                aria-label={`Priority for ${task.display_key}`}
              >
                {TASK_PRIORITY_OPTIONS.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>
            </div>
          );
        },
      },
      {
        id: "assignee",
        header: TASK_TABLE_COLUMN_LABELS.assignee,
        className: "w-[96px] whitespace-nowrap overflow-hidden !px-1",
        headerClassName: "w-[96px] !px-1",
        sortValue: (item) =>
          tasksById.get(Number(item.id))?.assignee_name ?? "",
        cell: (item) => {
          const task = tasksById.get(Number(item.id));
          if (!task) return "—";
          const isUpdating = !!updatingTaskIds[task.id];
          const isPending = task.id < 0;
          const options = getAssigneeOptionsForTask(task);
          return (
            <TaskAssigneeAvatarSelect
              value={
                task.assigned_employee_id != null
                  ? String(task.assigned_employee_id)
                  : "unassigned"
              }
              options={options}
              onChange={(value) => void handleInlineAssigneeChange(task, value)}
              disabled={isUpdating || isPending}
              ariaLabel={`Assignee for ${task.display_key}`}
            />
          );
        },
      },
      {
        id: "approver",
        header: TASK_TABLE_COLUMN_LABELS.approver,
        className:
          "hidden sm:table-cell w-[96px] whitespace-nowrap overflow-hidden !px-1",
        headerClassName: "hidden sm:table-cell w-[96px] !px-1",
        sortValue: (item) =>
          tasksById.get(Number(item.id))?.approver_name ?? "",
        cell: (item) => {
          const task = tasksById.get(Number(item.id));
          if (!task) return "—";
          const isUpdating = !!updatingTaskIds[task.id];
          const isPending = task.id < 0;
          const options = getApproverOptionsForTask(task);
          return (
            <TaskAssigneeAvatarSelect
              value={
                task.approver_employee_id != null
                  ? String(task.approver_employee_id)
                  : "unassigned"
              }
              options={options}
              onChange={(value) => void handleInlineApproverChange(task, value)}
              disabled={isUpdating || isPending}
              ariaLabel={`Approver for ${task.display_key}`}
            />
          );
        },
      },
      {
        id: "deadline",
        header: "Deadline",
        className:
          "hidden sm:table-cell w-[130px] whitespace-nowrap overflow-hidden",
        headerClassName: "hidden sm:table-cell w-[130px]",
        sortValue: (item) => tasksById.get(Number(item.id))?.end_date ?? "",
        cell: (item) => {
          const task = tasksById.get(Number(item.id));
          if (!task) return "—";
          const isUpdating = !!updatingTaskIds[task.id];
          return (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex shrink-0 items-center"
            >
              <Input
                type="date"
                value={toDateInputValue(task.end_date)}
                onChange={(e) =>
                  void handleInlineDeadlineChange(task, e.target.value)
                }
                disabled={isUpdating}
                className="h-7 w-[120px] shrink-0 px-2 py-0.5 text-xs border-border/40 bg-transparent shadow-none hover:bg-muted/40 hover:border-border/70"
                aria-label={`Deadline for ${task.display_key}`}
              />
            </div>
          );
        },
      },
    ],
    [
      getApproverOptionsForTask,
      getAssigneeOptionsForTask,
      handleInlineApproverChange,
      handleInlineAssigneeChange,
      handleInlineDeadlineChange,
      handleInlinePriorityChange,
      handleInlineStatusChange,
      orderedStatuses,
      statusByName,
      tasksById,
      updatingTaskIds,
    ],
  );

  useEffect(() => {
    if (!inlineAddActive) return;
    if (!filterInlineProjectId) return;
    setInlineProject((current) => current || filterInlineProjectId);
  }, [inlineAddActive, filterInlineProjectId]);

  useEffect(() => {
    if (!inlineAddActive || !inlineProject) return;
    if (inlineApprover !== "unassigned") return;
    const proj = creatableProjects.find(
      (project) => String(project.id) === inlineProject,
    );
    if (proj?.project_manager_employee_id != null) {
      setInlineApprover(String(proj.project_manager_employee_id));
    }
  }, [creatableProjects, inlineAddActive, inlineApprover, inlineProject]);

  const resetInlineAdd = useCallback(() => {
    setInlineTitle("");
    setInlineProject(filterInlineProjectId);
    setInlineProjectInvalid(false);
    setInlineAssignee("unassigned");
    setInlineApprover("unassigned");
    setInlineDeadline("");
    setInlinePriority("medium");
    setInlineAddActive(false);
  }, [filterInlineProjectId]);

  const handleInlineProjectChange = useCallback(
    (projectId: string) => {
      setInlineProject(projectId);
      setInlineProjectInvalid(false);
      const proj = creatableProjects.find(
        (project) => String(project.id) === projectId,
      );
      if (proj?.project_manager_employee_id != null) {
        setInlineApprover(String(proj.project_manager_employee_id));
      }
    },
    [creatableProjects],
  );

  const focusInlineProjectPicker = useCallback(() => {
    setInlineProjectInvalid(true);
    inlineProjectPickerRef.current?.openAndFocus();
  }, []);

  const handleInlineCreateTask = useCallback(async (): Promise<boolean> => {
    const title = inlineTitle.trim();
    const projectId = inlineProject;
    if (!projectId) {
      setNotice("Select a project before creating a task.");
      focusInlineProjectPicker();
      return false;
    }
    if (!title) return false;
    if (createInFlightRef.current) return false;

    const parsedProjectId = parseInt(projectId, 10);
    const assignedEmployeeId =
      inlineAssignee !== "unassigned" ? parseInt(inlineAssignee, 10) : null;
    const assigneeName =
      assignedEmployeeId == null
        ? null
        : employeeOptions.find((option) => option.id === assignedEmployeeId)
          ?.label ?? null;
    const approverEmployeeId =
      inlineApprover !== "unassigned" ? parseInt(inlineApprover, 10) : null;
    const approverName =
      approverEmployeeId == null
        ? null
        : employeeOptions.find((option) => option.id === approverEmployeeId)
          ?.label ?? null;
    const project = creatableProjects.find(
      (entry) => entry.id === parsedProjectId,
    );
    const defaultStatus = orderedStatuses[0]?.name ?? "backlog";
    const statusMeta = statusByName.get(defaultStatus.toLowerCase());
    const tempId = -Date.now();
    const now = new Date().toISOString();

    const optimisticTask: BoardTask = {
      id: tempId,
      project_id: parsedProjectId,
      title,
      status: defaultStatus,
      category: statusMeta?.category ?? "backlog",
      priority: inlinePriority,
      end_date: inlineDeadline || null,
      number: 0,
      display_key: "…",
      project_key: project?.key ?? "",
      project_name: project?.name ?? "",
      branch_name: null,
      assigned_employee_id: assignedEmployeeId,
      assignee_name: assigneeName,
      approver_employee_id: approverEmployeeId,
      approver_name: approverName,
      pr_count: 0,
      latest_pr_state: null,
      created_at: now,
      updated_at: now,
    };

    setInlineTitle("");
    setInlineProjectInvalid(false);
    startTransition(() => {
      setTasks((prev) => [optimisticTask, ...prev]);
    });

    createInFlightRef.current = true;
    try {
      const created = await tasksApi.create({
        project_id: parsedProjectId,
        title,
        priority: inlinePriority,
        assigned_employee_id: assignedEmployeeId,
        approver_employee_id: approverEmployeeId,
        end_date: inlineDeadline || null,
      });
      startTransition(() => {
        setTasks((prev) =>
          prev.map((task) => (task.id === tempId ? created : task)),
        );
      });
      void mutateResource("/api/tasks");
      return true;
    } catch (err) {
      startTransition(() => {
        setTasks((prev) => prev.filter((task) => task.id !== tempId));
      });
      setNotice(err instanceof Error ? err.message : "Failed to create task");
      return false;
    } finally {
      createInFlightRef.current = false;
    }
  }, [
    creatableProjects,
    employeeOptions,
    focusInlineProjectPicker,
    inlineApprover,
    inlineAssignee,
    inlineDeadline,
    inlinePriority,
    inlineProject,
    inlineTitle,
    orderedStatuses,
    statusByName,
  ]);

  const handleInlineAddCommit = useCallback(() => {
    void (async () => {
      const created = await handleInlineCreateTask();
      if (created) {
        setInlineAddActive(false);
      }
    })();
  }, [handleInlineCreateTask]);

  const renderInlineAddRow = useCallback(
    ({
      selectionEnabled,
    }: {
      colSpan: number;
      columnCount: number;
      selectionEnabled: boolean;
    }) => {
      if (!inlineAddActive) {
        return null;
      }

      const defaultStatus = orderedStatuses[0]?.name ?? "backlog";
      const selectedInlineProject = creatableProjects.find(
        (project) => String(project.id) === inlineProject,
      );

      return (
        <TaskListInlineAddRow
          active={inlineAddActive}
          hasData={() => hasInlineTaskDraft(inlineTitle)}
          onDismiss={resetInlineAdd}
          onCommit={handleInlineAddCommit}
          className={cn(inlineAddRowClassName, "h-11")}
        >
          {selectionEnabled && (
            <TableCell className="w-10 !px-2 py-0" />
          )}
          <TableCell className="w-[100px] !pl-2 py-0">
            {selectedInlineProject?.key ? (
              <span className="block truncate font-mono text-xs text-muted-foreground">
                {selectedInlineProject.key}-
              </span>
            ) : (
              <span className="text-xs text-muted-foreground/60">Key</span>
            )}
          </TableCell>
          <TableCell className="max-w-0 w-full py-0">
            {isBelowSm ? (
              <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
                <InlineProjectPicker
                  ref={inlineProjectPickerRef}
                  value={inlineProject}
                  projects={creatableProjects}
                  loading={projectsLoading && !projectsRes}
                  invalid={inlineProjectInvalid}
                  onChange={handleInlineProjectChange}
                  compact
                />
                <div className="min-w-0 flex-1">
                  <TaskListInlineTitleInput
                    value={inlineTitle}
                    onChange={setInlineTitle}
                    onSubmit={() => void handleInlineCreateTask()}
                    onCancel={resetInlineAdd}
                    autoFocus
                  />
                </div>
              </div>
            ) : (
              <TaskListInlineTitleInput
                value={inlineTitle}
                onChange={setInlineTitle}
                onSubmit={() => void handleInlineCreateTask()}
                onCancel={resetInlineAdd}
                autoFocus
              />
            )}
          </TableCell>
          <TableCell className="hidden sm:table-cell w-[156px] whitespace-nowrap overflow-hidden py-0">
            {!isBelowSm ? (
              <InlineProjectPicker
                ref={inlineProjectPickerRef}
                value={inlineProject}
                projects={creatableProjects}
                loading={projectsLoading && !projectsRes}
                invalid={inlineProjectInvalid}
                onChange={handleInlineProjectChange}
              />
            ) : null}
          </TableCell>
          <TableCell className="w-[104px] sm:w-[140px] py-0 whitespace-nowrap">
            <span className="text-xs capitalize text-muted-foreground">
              {defaultStatus.replace(/_/g, " ")}
            </span>
          </TableCell>
          <TableCell className="hidden sm:table-cell w-[100px] whitespace-nowrap overflow-hidden py-0">
            <div
              onClick={(event) => event.stopPropagation()}
              className="shrink-0"
            >
              <select
                value={inlinePriority}
                onChange={(event) => setInlinePriority(event.target.value)}
                className={cn(listInlineSelectClassName, "w-[90px] text-xs")}
                aria-label="New task priority"
              >
                {TASK_PRIORITY_OPTIONS.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>
            </div>
          </TableCell>
          <TableCell className="w-[96px] whitespace-nowrap overflow-hidden !px-1 py-0">
            <TaskAssigneeAvatarSelect
              value={inlineAssignee}
              options={employeeOptions}
              onChange={setInlineAssignee}
              ariaLabel="New task assignee"
            />
          </TableCell>
          <TableCell className="hidden sm:table-cell w-[96px] whitespace-nowrap overflow-hidden !px-1 py-0">
            <TaskAssigneeAvatarSelect
              value={inlineApprover}
              options={employeeOptions}
              onChange={setInlineApprover}
              ariaLabel="New task approver"
            />
          </TableCell>
          <TableCell className="hidden sm:table-cell w-[130px] whitespace-nowrap overflow-hidden py-0">
            <div
              onClick={(event) => event.stopPropagation()}
              className="flex shrink-0 items-center"
            >
              <Input
                type="date"
                value={inlineDeadline}
                onChange={(event) => setInlineDeadline(event.target.value)}
                className="h-7 w-[120px] shrink-0 px-2 py-0.5 text-xs border-border/40 bg-transparent shadow-none hover:bg-muted/40 hover:border-border/70"
                aria-label="New task deadline"
              />
            </div>
          </TableCell>
        </TaskListInlineAddRow>
      );
    },
    [
      creatableProjects,
      employeeOptions,
      handleInlineAddCommit,
      handleInlineCreateTask,
      handleInlineProjectChange,
      inlineAddActive,
      inlineApprover,
      inlineAssignee,
      inlineDeadline,
      inlinePriority,
      inlineProject,
      inlineProjectInvalid,
      inlineTitle,
      isBelowSm,
      orderedStatuses,
      projectsLoading,
      projectsRes,
      resetInlineAdd,
    ],
  );

  const handleItemMove = useCallback(
    async (item: CollectionItem, toColumnId: string) => {
      const task = tasksById.get(Number(item.id));
      const toStatus = statusByName.get(toColumnId.toLowerCase());
      if (!task || !toStatus) return;
      const fromCategory = task.category ?? "backlog";
      const check = canMove(user?.role, fromCategory, toStatus.category);
      if (!check.allowed) {
        setNotice(check.reason ?? "Move not allowed");
        return;
      }
      const previous = task;
      patchInFlightRef.current += 1;
      setTasks((prev) =>
        reorderTasks(
          prev.map((t) =>
            t.id === task.id
              ? { ...t, status: toStatus.name, category: toStatus.category }
              : t,
          ),
        ),
      );
      try {
        const updated = await tasksApi.update(task.id, {
          status: toStatus.name,
        });
        const mergeTask = (list: BoardTask[]) =>
          reorderTasks(
            list.map((t) =>
              t.id === task.id ? { ...t, ...updated } : t,
            ),
          );
        setTasks((prev) => mergeTask(prev));
        await mutateBoard(
          (current) => {
            if (!current?.data) return current;
            return { ...current, data: mergeTask(current.data) };
          },
          { revalidate: false, populateCache: true },
        );
      } catch (err) {
        setTasks((prev) =>
          reorderTasks(
            prev.map((t) => (t.id === previous.id ? previous : t)),
          ),
        );
        setNotice(err instanceof Error ? err.message : "Move failed");
      } finally {
        patchInFlightRef.current = Math.max(0, patchInFlightRef.current - 1);
        if (patchInFlightRef.current === 0) {
          setTasksOverride(null);
        }
      }
    },
    [mutateBoard, reorderTasks, tasksById, statusByName, user?.role],
  );

  const startInlineAdd = useCallback(() => {
    startTransition(() => {
      setViewMode("list");
      setInlineAddActive(true);
    });
  }, [setViewMode]);

  const confirmBulkDelete = async () => {
    if (selectedTaskIds.length === 0) return;
    setIsDeleting(true);
    try {
      await Promise.all(selectedTaskIds.map((id) => tasksApi.delete(id)));
      const deletedSet = new Set(selectedTaskIds);
      setTasks((prev) => prev.filter((task) => !deletedSet.has(task.id)));
      setSelectedTaskIds([]);
      setBulkDeleteDialogOpen(false);
      void mutateResource("/api/tasks");
    } catch (err) {
      console.error("Error deleting selected tasks:", err);
      setNotice(
        err instanceof Error
          ? err.message
          : "Failed to delete selected tasks. Please try again.",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const emptyMessage = overdueOnly
    ? "No overdue tasks found."
    : "No tasks found. Create one to get started.";

  const renderTasks = (mode: CollectionViewMode) => {
    if (mode === "list") {
      return (
        <CollectionView
          loading={loading}
          items={items}
          columns={listColumns}
          primaryColumnId="title"
          selectable
          selectedIds={selectedTaskIds}
          onSelectedIdsChange={(ids) =>
            setSelectedTaskIds(ids.map((id) => Number(id)))
          }
          getRowHref={taskHref}
          onRowClick={(item) => {
            const href = taskHref(item);
            if (href) router.push(href);
          }}
          emptyMessage={emptyMessage}
          loadingMessage="Loading tasks…"
          renderHeaderRow={renderInlineAddRow}
          compactRows
          resizableColumns
          columnWidthStorageKey={ORG_TASKS_COL_WIDTHS_KEY}
          defaultColumnWidths={ORG_TASKS_DEFAULT_COL_WIDTHS}
          titleColumnId="title"
          defaultSortColumnId="status"
        />
      );
    }

    if (mode === "kanban") {
      return (
        <CollectionKanbanView
          items={items}
          columns={kanbanColumns}
          groupBy={groupBy}
          renderCard={renderKanbanCard}
          getRowHref={taskHref}
          onItemMove={handleItemMove}
          loading={loading}
          emptyMessage={emptyMessage}
          loadingMessage="Loading tasks…"
          className="flex-1"
        />
      );
    }

    if (visibleTasks.length === 0) {
      return (
        <div className="flex h-48 items-center justify-center rounded-md border border-border bg-card text-sm text-muted-foreground">
          {loading ? "Loading tasks…" : emptyMessage}
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {visibleTasks.map((task) => (
          <TaskBoardCard
            key={task.id}
            task={task}
            onTaken={onTaken}
            interactive="click"
            onClick={() => router.push(`/tasks/${task.display_key}`)}
          />
        ))}
      </div>
    );
  };

  const activeMobileFilterCount =
    (projectFilter !== "all" ? 1 : 0) + (assigneeFilter !== "all" ? 1 : 0);

  const bulkDeleteButton =
    viewMode === "list" && selectedTaskIds.length > 0 ? (
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={() => setBulkDeleteDialogOpen(true)}
        aria-label={`Delete ${selectedTaskIds.length} selected task${selectedTaskIds.length === 1 ? "" : "s"}`}
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    ) : null;

  return (
    <div className="flex h-full flex-col gap-3 px-0 py-3 md:gap-4 md:p-4">
      {/* Mobile toolbar: compact 2-row layout */}
      <div className="flex flex-col gap-2.5 md:hidden">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              placeholder="Search tasks or keys…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={cn("h-9 pl-9", search && "pr-8")}
              aria-label="Search tasks or keys"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={cn(
                  "h-9 shrink-0 gap-1.5 border-dashed px-3 text-xs",
                  activeMobileFilterCount > 0 &&
                    "border-primary/40 bg-primary/10 text-foreground",
                )}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Filters</span>
                {activeMobileFilterCount > 0 ? (
                  <Badge
                    variant="secondary"
                    className="h-4 rounded-sm px-1 text-[10px] font-medium"
                  >
                    {activeMobileFilterCount}
                  </Badge>
                ) : null}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 space-y-3 p-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Project</Label>
                <Select
                  value={projectFilter}
                  onValueChange={setProjectFilter}
                >
                  <SelectTrigger className="h-9 w-full">
                    <SelectValue placeholder="All projects" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All projects</SelectItem>
                    {projectOptions.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {p.key ? `${p.key} · ` : ""}
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">
                  Assignee
                </Label>
                <Select
                  value={assigneeFilter}
                  onValueChange={setAssigneeFilter}
                >
                  <SelectTrigger className="h-9 w-full">
                    <SelectValue placeholder="All assignees" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All assignees</SelectItem>
                    {employees.map((e) => (
                      <SelectItem key={e.id} value={String(e.id)}>
                        {e.first_name} {e.last_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {activeMobileFilterCount > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 w-full text-xs"
                  onClick={() => {
                    setProjectFilter("all");
                    setAssigneeFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
            </PopoverContent>
          </Popover>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto py-0.5">
            <button
              type="button"
              aria-pressed={myTasksOnly}
              onClick={() => setMyTasksOnly((v) => !v)}
              className={cn(
                "h-8 shrink-0 rounded-md border px-2.5 text-xs font-medium transition-colors",
                myTasksOnly
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              My tasks
            </button>

            <button
              type="button"
              aria-pressed={overdueOnly}
              onClick={() => handleOverdueChange(!overdueOnly)}
              className={cn(
                "inline-flex h-8 shrink-0 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors",
                overdueOnly
                  ? "border-destructive/40 bg-destructive/15 text-destructive"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Overdue</span>
            </button>
          </div>

          <CollectionPageToolbar
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            newAction={{
              label: "New task",
              onClick: startInlineAdd,
              ariaLabel: "Create new task",
            }}
            className="shrink-0"
          >
            {bulkDeleteButton}
          </CollectionPageToolbar>
        </div>
      </div>

      {/* Desktop toolbar */}
      <div className="hidden md:flex md:flex-wrap md:items-center md:gap-3">
        <div className="relative w-56">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            placeholder="Search tasks or keys (e.g. ACME-12)…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pl-9"
          />
        </div>
        <Select value={projectFilter} onValueChange={setProjectFilter}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Project" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All projects</SelectItem>
            {projectOptions.map((p) => (
              <SelectItem key={p.id} value={String(p.id)}>
                {p.key ? `${p.key} · ` : ""}
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={assigneeFilter} onValueChange={setAssigneeFilter}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Assignee" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All assignees</SelectItem>
            {employees.map((e) => (
              <SelectItem key={e.id} value={String(e.id)}>
                {e.first_name} {e.last_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2">
          <Switch
            id="my-tasks"
            checked={myTasksOnly}
            onCheckedChange={setMyTasksOnly}
          />
          <Label htmlFor="my-tasks" className="cursor-pointer text-sm">
            My tasks
          </Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch
            id="overdue-tasks"
            checked={overdueOnly}
            onCheckedChange={handleOverdueChange}
          />
          <Label
            htmlFor="overdue-tasks"
            className="flex cursor-pointer items-center gap-1.5 text-sm"
          >
            <AlertTriangle
              className={cn(
                "h-3.5 w-3.5",
                overdueOnly ? "text-red-500" : "text-muted-foreground",
              )}
            />
            Overdue tasks
          </Label>
        </div>
        <CollectionPageToolbar
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          newAction={{
            label: "New task",
            onClick: startInlineAdd,
            ariaLabel: "Create new task",
          }}
          className="ml-auto"
        >
          {bulkDeleteButton}
        </CollectionPageToolbar>
      </div>

      {notice && (
        <div className="rounded-md border border-border bg-muted px-3 py-2 text-sm text-foreground">
          {notice}
        </div>
      )}

      <div
        className={cn(
          "min-h-0 flex-1",
          viewMode === "kanban" && "flex flex-col",
        )}
      >
        {renderTasks(viewMode)}
      </div>
      <Dialog
        open={bulkDeleteDialogOpen}
        onOpenChange={setBulkDeleteDialogOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Selected Tasks</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{" "}
              <strong className="text-foreground">
                {selectedTaskIds.length}
              </strong>{" "}
              selected task{selectedTaskIds.length === 1 ? "" : "s"}? This
              action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setBulkDeleteDialogOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={confirmBulkDelete}
              disabled={isDeleting}
            >
              {isDeleting
                ? "Deleting…"
                : `Delete ${selectedTaskIds.length} Task${selectedTaskIds.length === 1 ? "" : "s"}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
