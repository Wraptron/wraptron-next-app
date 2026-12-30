"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  startTransition,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { TargetDateStatusLabel } from "@/components/target-date-status-label";
import { formatProjectDate } from "@/lib/format-date";
import {
  buildStatusMetaByName,
  compareTasksByDefaultOrder,
  statusWorkflowSortKey,
} from "@/lib/task-list-order";
import {
  projectsApi,
  integrationsApi,
  employeesApi,
  taskStatusesApi,
  getApiErrorMessage,
  WORKFLOW_CATEGORY_LABELS,
  WORKFLOW_CATEGORY_ORDER,
  type Project,
  type Task,
  type TaskStatus,
  type Employee,
  type GitHubCommit,
  type Integration,
} from "@/lib/api";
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
import { GitHubIntegration } from "@/components/github-integration";
import { ProjectFormSheet } from "@/components/project-form-sheet";
import { mutateResource } from "@/lib/swr";
import {
  TaskListInlineTitleInput,
  TaskListInlineAddRow,
  hasInlineTaskDraft,
  inlineAddRowClassName,
  inlineTaskFieldClassName,
  listInlineSelectClassName,
  TASK_PRIORITY_OPTIONS,
} from "@/components/task-list-add-row";
import { TaskAssigneeAvatarSelect } from "@/components/task-assignee-avatar-select";
import { ColumnResizeHandle } from "@/components/column-resize-handle";
import { GitHubCommitsView } from "@/components/github-commits-view";
import { ProjectTaskCompletion } from "@/components/project-task-completion";
import { RequirementsTab } from "@/components/requirements/requirements-tab";
import { cn } from "@/lib/utils";
import {
  TASK_TABLE_COLUMN_LABELS,
  formatTaskTableDate,
} from "@/lib/task-table-columns";
import {
  PROJECT_TASKS_COL_WIDTHS_KEY,
  PROJECT_TASKS_DEFAULT_COL_WIDTHS,
  SELECTION_COLUMN_ID,
  useIsBelowSm,
  useResizableTableColumns,
} from "@/lib/resizable-table-columns";
import { usePageTitle } from "@/contexts/page-title-context";
import {
  ArrowLeft,
  Loader2,
  MoreVertical,
  AlertCircle,
  CheckCircle2,
  Clock,
  User,
  List,
  LayoutGrid,
  Columns,
  ChevronRight,
  ChevronDown,
  Folder,
  File,
  Edit,
  Plus,
  GripVertical,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Filter,
  GanttChart,
  Trash2,
  FileText,
  Printer,
  Github,
  ExternalLink,
  GitBranch,
  Users,
} from "lucide-react";
import { TaskGanttLoader } from "@/components/gantt/TaskGanttLoader";
import {
  KanbanDragHandle,
  type KanbanDragHandleBindings,
} from "@/components/collection-kanban-view";

const SERVICE_OPTIONS = [
  "AI Development",
  "Business Website",
  "E-Commerce Website",
  "Mobile App",
  "Portfolio/Casestudy Website",
  "Web App",
  "Support and Maintenance",
  "Other",
] as const;

interface ProjectCharterDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
}

const ProjectCharterDialog: React.FC<ProjectCharterDialogProps> = ({
  open,
  onOpenChange,
  project,
}) => {
  /** Locale long-form formatter kept for target_date in the charter. */
  const formatTargetDate = (dateString?: string) => {
    if (!dateString) return "Not set";
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const handlePrint = () => {
    const printContent = document.getElementById("project-charter-content");
    const windowUrl = "about:blank";
    const uniqueName = new Date();
    const windowName = "Print" + uniqueName.getTime();
    const printWindow = window.open(
      windowUrl,
      windowName,
      "width=800,height=600",
    );

    if (printWindow && printContent) {
      printWindow.document.write(`
        <html>
          <head>
            <title>Project Charter - ${project.project_name}</title>
            <style>
              body { font-family: system-ui, -apple-system, sans-serif; line-height: 1.5; padding: 40px; color: #111; }
              h1 { font-size: 24px; margin-bottom: 20px; border-bottom: 2px solid #eee; padding-bottom: 10px; }
              h2 { font-size: 18px; margin-top: 24px; margin-bottom: 12px; color: #333; font-weight: 600; }
              p { margin-bottom: 10px; font-size: 14px; }
              .section { margin-bottom: 24px; }
              .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
              .badge { display: inline-block; padding: 4px 8px; border: 1px solid #ddd; border-radius: 4px; font-size: 12px; margin-right: 4px; margin-bottom: 4px; background: #f8f9fa; }
              ul { margin-top: 4px; padding-left: 20px; }
              li { font-size: 14px; margin-bottom: 4px; }
              pre { background: #f5f5f5; padding: 10px; border-radius: 4px; white-space: pre-wrap; font-size: 13px; font-family: monospace; }
            </style>
          </head>
          <body>
            ${printContent.innerHTML}
          </body>
        </html>
      `);
      printWindow.document.close();
      printWindow.focus();
      printWindow.print();
    }
  };

  // Calculate Out of Scope Items (Services NOT selected)
  const outOfScope = SERVICE_OPTIONS.filter(
    (s) => !project.services_offered?.includes(s) && s !== "Other",
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle>Project Charter</DialogTitle>
            <Button variant="outline" size="sm" onClick={handlePrint}>
              <Printer className="h-4 w-4 mr-2" />
              Print Charter
            </Button>
          </div>
        </DialogHeader>

        <div id="project-charter-content" className="space-y-6 pt-4">
          {/* Header Info */}
          <div>
            <h1 className="text-2xl font-bold">{project.project_name}</h1>
            <div className="text-muted-foreground text-sm mt-1">
              Generated on {new Date().toLocaleDateString()}
            </div>
            <div className="mt-4 flex gap-6 text-sm text-muted-foreground">
              <div>
                <span className="font-semibold">ID:</span> {project.id}
              </div>
              <div>
                <span className="font-semibold">Status:</span> {project.status}
              </div>
              <div>
                <span className="font-semibold">Created:</span>{" "}
                {formatProjectDate(project.created_at)}
              </div>
            </div>
          </div>

          {/* 1. Executive Summary (Mapped to Basic Information) */}
          <div className="section">
            <h2 className="text-lg font-semibold border-b pb-2 mb-3">
              1. Executive Summary
            </h2>
            <p className="text-sm text-foreground">
              This project, <strong>{project.project_name}</strong>, aims to
              deliver {project.services_offered.join(", ")}
              {project.other_service_description
                ? ` and ${project.other_service_description}`
                : ""}
              . The project was created on{" "}
              {formatProjectDate(project.created_at)} with a target completion
              date of {formatTargetDate(project.target_date)}.
            </p>
          </div>

          {/* 2. Scope of Work (In Scope / Out of Scope) */}
          <div className="section grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h2 className="text-lg font-semibold border-b pb-2 mb-3">
                2. Scope of Work (In Scope)
              </h2>
              <ul className="list-disc list-inside text-sm text-muted-foreground">
                {project.services_offered.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
                {project.other_service_description && (
                  <li>Custom: {project.other_service_description}</li>
                )}
              </ul>
            </div>

            <div>
              <h2 className="text-lg font-semibold border-b pb-2 mb-3">
                Out of Scope
              </h2>
              <ul className="list-disc list-inside text-sm text-muted-foreground italic">
                {outOfScope.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
                {outOfScope.length === 0 && <li>None specified</li>}
              </ul>
            </div>
          </div>

          {/* 3. Technical Architecture */}
          <div className="section">
            <h2 className="text-lg font-semibold border-b pb-2 mb-3">
              3. Technical Architecture & Requirements
            </h2>
            <div className="space-y-4">
              {/* Target Users & Tech Stack */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Target Users
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {project.target_users || "Not specified"}
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Technology Stack
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {project.technology_stack || "Not specified"}
                  </p>
                </div>
              </div>

              {/* Requirements */}
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Business Requirements
                  </h3>
                  {project.functional_requirements ? (
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                      {project.functional_requirements}
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground italic">
                      None specified
                    </p>
                  )}
                  {/* Note: Mapping functional_requirements to Business Requirements as per user intuition or lack of specific business_req field, 
                           User asked for: "business requirements, functional requirements, non functional requirements". 
                           Since we don't have separate business/functional, we display functional here or assume they are mixed. 
                           Let's check if we can reuse functional_requirements for both or separate them if possible. 
                           The prompt asked to map "Technical Architecture with ... business requirements, functional requirements". 
                           We will display what we have. */}
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Functional Requirements
                  </h3>
                  {/* Since we mapped functional_requirements to "Business Requirements" above (often interchangeable in simple schemas), 
                             let's duplicate or clarify. Actually, let's use the field `functional_requirements` strictly here 
                             and maybe use `business_objectives` for Business Requirements? The user explicitly said "Success criteria with business goals".
                             Let's use `functional_requirements` here. */}
                  {project.functional_requirements ? (
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                      {project.functional_requirements}
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground italic">
                      None specified
                    </p>
                  )}
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Non-Functional Requirements
                  </h3>
                  {project.non_functional_requirements ? (
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                      {project.non_functional_requirements}
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground italic">
                      None specified
                    </p>
                  )}
                </div>
              </div>

              {/* Pages / Views and UX */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Pages / Views
                  </h3>
                  {project.pages_views && project.pages_views.length > 0 ? (
                    <div className="flex flex-wrap gap-2 mt-1">
                      {project.pages_views.map((page, i) => (
                        <Badge key={i} variant="secondary">
                          {page}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground italic">
                      No pages defined.
                    </p>
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    UX Design Preferences
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {project.ux_preference || "Not specified"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Milestones & Releases */}
          <div className="section">
            <h2 className="text-lg font-semibold border-b pb-2 mb-3">
              4. Milestones & Releases
            </h2>
            <div className="text-sm text-muted-foreground">
              {/* Milestones start-date row removed to avoid a second Created label. */}
              <div className="flex items-center justify-between py-2 border-b border-border max-w-md">
                <span className="font-medium">Target Completion</span>
                <span>{formatTargetDate(project.target_date)}</span>
              </div>
              {/* Future: If we add a releases array to the Project type, iterate here */}
            </div>
          </div>

          {/* 5. Success Criteria (Business Goals) */}
          <div className="section">
            <h2 className="text-lg font-semibold border-b pb-2 mb-3">
              5. Success Criteria
            </h2>
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Business Goals
                </h3>
                {project.business_objectives &&
                  project.business_objectives.length > 0 ? (
                  <ul className="list-disc list-inside text-sm text-muted-foreground mt-1">
                    {project.business_objectives.map((obj, i) => (
                      <li key={i}>{obj}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground italic">None defined</p>
                )}
              </div>
              {project.kpi && (
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Key Performance Indicators (KPIs)
                  </h3>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                    {project.kpi}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const PROJECT_PAGE_TABS = [
  "overview",
  "requirements",
  "tasks",
  "commits",
  "teams",
  "integrations",
] as const;

type ProjectPageTab = (typeof PROJECT_PAGE_TABS)[number];

function resolveProjectPageTab(raw: string | null): ProjectPageTab {
  if (
    raw != null &&
    (PROJECT_PAGE_TABS as readonly string[]).includes(raw)
  ) {
    return raw as ProjectPageTab;
  }
  return "overview";
}

export default function ProjectPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromSupport = searchParams?.get("from") === "support";
  const backHref = fromSupport ? "/projects/support" : "/projects";
  const backLabel = fromSupport ? "Back to Support" : "Back to Projects";
  const { setTitle, setSubtitle } = usePageTitle();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProjectPageTab>(() =>
    resolveProjectPageTab(searchParams.get("tab")),
  );
  const [charterOpen, setCharterOpen] = useState(false);
  const [editSheetOpen, setEditSheetOpen] = useState(false);

  const projectId = params?.id ? parseInt(params.id as string) : null;
  const tabFromUrl = resolveProjectPageTab(searchParams.get("tab"));

  useEffect(() => {
    if (!projectId || isNaN(projectId)) {
      setError("Invalid project ID");
      setLoading(false);
      return;
    }

    const fetchProject = async () => {
      try {
        setLoading(true);
        const data = await projectsApi.getById(projectId);
        setProject(data);
      } catch (err) {
        console.error("Error fetching project:", err);
        setError(err instanceof Error ? err.message : "Failed to load project");
      } finally {
        setLoading(false);
      }
    };

    fetchProject();
  }, [projectId]);

  // Keep tab in sync when ?tab= changes (e.g. back from a task, browser back/forward).
  useEffect(() => {
    setActiveTab(tabFromUrl);
  }, [tabFromUrl]);

  useEffect(() => {
    if (searchParams.get("edit") === "1" && project) {
      setEditSheetOpen(true);
      // Drop edit=1 but keep a valid ?tab= so the Tasks (etc.) selection survives.
      const tab = resolveProjectPageTab(searchParams.get("tab"));
      const qs = tab === "overview" ? "" : `?tab=${tab}`;
      router.replace(`/projects/${project.id}${qs}`, { scroll: false });
    }
  }, [searchParams, project, router]);

  const handleTabChange = useCallback(
    (value: string) => {
      const tab = resolveProjectPageTab(value);
      setActiveTab(tab);
      if (!projectId || isNaN(projectId)) return;
      const next = new URLSearchParams(searchParams.toString());
      next.delete("edit");
      if (tab === "overview") next.delete("tab");
      else next.set("tab", tab);
      const qs = next.toString();
      router.replace(
        `/projects/${projectId}${qs ? `?${qs}` : ""}`,
        { scroll: false },
      );
    },
    [projectId, router, searchParams],
  );

  const refreshProject = useCallback(async () => {
    if (!projectId || isNaN(projectId)) return;
    try {
      const data = await projectsApi.getById(projectId);
      setProject(data);
      void mutateResource("/api/projects");
    } catch (err) {
      console.error("Error refreshing project:", err);
    }
  }, [projectId]);

  // Update page title when project is loaded
  useEffect(() => {
    if (project) {
      setTitle(project.project_name);
    } else {
      setTitle(null);
      setSubtitle(null);
    }
    // Cleanup: clear title when component unmounts
    return () => {
      setTitle(null);
      setSubtitle(null);
    };
  }, [project, setTitle, setSubtitle]);

  // Update subtitle based on active tab
  useEffect(() => {
    const tabLabels: Record<string, string> = {
      overview: "",
      requirements: "",
      tasks: "Tasks",
      commits: "",
      teams: "",
      integrations: "",
    };
    setSubtitle(tabLabels[activeTab] || null);
  }, [activeTab, setSubtitle]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="max-w-md">
          <CardContent className="pt-6">
            <p className="text-red-600 mb-4">{error || "Project not found"}</p>
            <Link href={backHref}>
              <Button variant="outline">{backLabel}</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  /** Locale long-form formatter kept for target_date on the overview card. */
  const formatTargetDate = (dateString?: string) => {
    if (!dateString) return "Not set";
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="w-full px-3 py-4 sm:px-4 sm:py-6 lg:px-8 lg:py-8 xl:px-10">
        <div className="mb-4 sm:mb-6">
          <Link href={backHref}>
            <Button variant="ghost" className="mb-3 sm:mb-4 -ml-1">
              <ArrowLeft className="h-4 w-4 mr-2" />
              {backLabel}
            </Button>
          </Link>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <Badge
                variant={
                  project.status === "completed"
                    ? "default"
                    : project.status === "in_progress"
                      ? "secondary"
                      : "outline"
                }
              >
                {project.status}
              </Badge>
              <span className="text-sm text-muted-foreground truncate">
                Created {formatProjectDate(project.created_at)}
              </span>
              <TargetDateStatusLabel
                targetDate={project.target_date}
                projectStatus={project.status}
              />
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCharterOpen(true)}
                className="flex-1 sm:flex-initial min-w-0"
              >
                <FileText className="h-4 w-4 mr-2 shrink-0" />
                <span className="truncate">Project Charter</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditSheetOpen(true)}
                className="flex-1 sm:flex-initial min-w-0 w-full sm:w-auto"
              >
                <Edit className="h-4 w-4 mr-2 shrink-0" />
                Edit Project
              </Button>
            </div>
          </div>
        </div>

        <ProjectCharterDialog
          open={charterOpen}
          onOpenChange={setCharterOpen}
          project={project}
        />

        <ProjectFormSheet
          open={editSheetOpen}
          onOpenChange={setEditSheetOpen}
          project={project}
          onSuccess={refreshProject}
        />

        <Tabs
          value={activeTab}
          onValueChange={handleTabChange}
          className="space-y-4"
        >
          <div className="overflow-x-auto -mx-3 px-3 sm:mx-0 sm:px-0">
            <TabsList className="inline-flex w-max min-w-0 flex-nowrap">
              <TabsTrigger value="overview" className="shrink-0">
                Overview
              </TabsTrigger>
              <TabsTrigger value="requirements" className="shrink-0">
                Requirements
              </TabsTrigger>
              <TabsTrigger value="tasks" className="shrink-0">
                Tasks
              </TabsTrigger>
              <TabsTrigger value="commits" className="shrink-0">
                Commits
              </TabsTrigger>
              <TabsTrigger value="teams" className="shrink-0">
                Teams
              </TabsTrigger>
              <TabsTrigger value="integrations" className="shrink-0">
                Integrations
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="overview" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Completion</CardTitle>
              </CardHeader>
              <CardContent>
                <ProjectTaskCompletion tasks={project.tasks} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Basic Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">
                      Services Offered
                    </p>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {project.services_offered?.map((service, idx) => (
                        <Badge key={idx} variant="outline">
                          {service}
                        </Badge>
                      ))}
                      {project.other_service_description && (
                        <Badge variant="outline">
                          Other: {project.other_service_description}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">
                      Created
                    </p>
                    <p className="text-sm">
                      {formatProjectDate(project.created_at)}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">
                      Target Date
                    </p>
                    <p className="text-sm">
                      {formatTargetDate(project.target_date)}
                    </p>
                    <TargetDateStatusLabel
                      targetDate={project.target_date}
                      projectStatus={project.status}
                      className="mt-0.5 block"
                    />
                  </div>
                </div>
                <div className="pt-4 border-t">
                  <p className="text-sm font-medium text-foreground mb-4">
                    Additional Information
                  </p>
                  <div className="space-y-4">
                    {project.business_objectives &&
                      project.business_objectives.length > 0 && (
                        <div>
                          <p className="text-sm font-medium text-muted-foreground mb-2">
                            Project Objectives
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {project.business_objectives.map(
                              (objective, idx) => (
                                <Badge key={idx} variant="outline">
                                  {objective}
                                </Badge>
                              ),
                            )}
                          </div>
                        </div>
                      )}
                    {project.kpi && (
                      <div>
                        <p className="text-sm font-medium text-muted-foreground mb-2">
                          Goals & KPIs
                        </p>
                        <div className="prose prose-sm max-w-none">
                          <pre className="whitespace-pre-wrap font-sans text-sm bg-muted p-3 rounded overflow-x-auto max-w-full">
                            {project.kpi}
                          </pre>
                        </div>
                      </div>
                    )}
                    {project.target_users && (
                      <div>
                        <p className="text-sm font-medium text-muted-foreground mb-2">
                          Target Users
                        </p>
                        <div className="prose prose-sm max-w-none">
                          <pre className="whitespace-pre-wrap font-sans text-sm bg-muted p-3 rounded overflow-x-auto max-w-full">
                            {project.target_users}
                          </pre>
                        </div>
                      </div>
                    )}
                    {project.project_references && (
                      <div>
                        <p className="text-sm font-medium text-muted-foreground mb-2">
                          References
                        </p>
                        <div className="prose prose-sm max-w-none">
                          <pre className="whitespace-pre-wrap font-sans text-sm bg-muted p-3 rounded overflow-x-auto max-w-full">
                            {project.project_references}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="requirements" className="space-y-4">
            {projectId != null ? (
              <RequirementsTab
                projectId={projectId}
                projectName={project.project_name}
              />
            ) : null}
          </TabsContent>

          <TabsContent value="tasks" className="space-y-4">
            <TaskViewSwitcher
              tasks={project.tasks || []}
              projectId={projectId!}
              projectKey={project.key}
              projectManagerEmployeeId={project.project_manager_employee_id}
              onTaskUpdate={(taskUpdate) => {
                if (taskUpdate) {
                  setProject((current) =>
                    current ? mergeTaskIntoProject(current, taskUpdate) : current,
                  );
                  return;
                }
                if (projectId) {
                  projectsApi.getById(projectId).then(setProject);
                }
              }}
            />
          </TabsContent>

          <TabsContent value="commits" className="space-y-4">
            <GitHubCommitsView projectId={projectId!} />
          </TabsContent>

          <TabsContent value="teams" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Team Members
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">
                  Team management will appear here.
                </p>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="integrations" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Integrations</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <GitHubIntegration projectId={projectId!} />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

// Task View Switcher Component
type TaskViewMode = "list" | "board" | "card" | "gantt";

const PROJECT_TASKS_VIEW_KEY = "project_tasks_view_mode";

/** Merge a PUT/create task response into project.tasks without dropping existing fields. */
function mergeTaskIntoProject(project: Project, taskUpdate: Task): Project {
  const tasks = project.tasks ?? [];
  const index = tasks.findIndex((t) => t.id === taskUpdate.id);
  if (index >= 0) {
    const next = [...tasks];
    next[index] = { ...next[index], ...taskUpdate };
    return { ...project, tasks: next };
  }
  return {
    ...project,
    tasks: [taskUpdate, ...tasks],
  };
}

/** Canonical task URL when key+number exist; otherwise the legacy project task route. */
function projectTaskHref(
  projectId: number,
  projectKey: string | undefined,
  task: Pick<Task, "id" | "number">,
): string {
  if (projectKey && task.number != null) {
    return `/tasks/${projectKey}-${task.number}?from=project&projectId=${projectId}`;
  }
  return `/projects/${projectId}/tasks/${task.id}`;
}

function TaskViewSwitcher({
  tasks,
  projectId,
  projectKey,
  projectManagerEmployeeId,
  onTaskUpdate,
}: {
  tasks: Task[];
  projectId: number;
  projectKey?: string;
  projectManagerEmployeeId?: number | null;
  onTaskUpdate: (taskUpdate?: Task) => void;
}) {
  const [viewMode, setViewMode] = useState<TaskViewMode>(() => {
    if (typeof window !== "undefined") {
      const saved =
        localStorage.getItem(PROJECT_TASKS_VIEW_KEY) ||
        localStorage.getItem("tasks_view_mode");
      if (
        saved === "list" ||
        saved === "board" ||
        saved === "card" ||
        saved === "gantt"
      ) {
        return saved as TaskViewMode;
      }
    }
    return "board";
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem(PROJECT_TASKS_VIEW_KEY, viewMode);
    }
  }, [viewMode]);

  const [inlineAddRequestId, setInlineAddRequestId] = useState(0);

  const startInlineAdd = () => {
    setViewMode("list");
    setInlineAddRequestId((id) => id + 1);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
        <Button
          onClick={startInlineAdd}
          size="sm"
          className="w-full sm:w-auto"
        >
          <Plus className="h-4 w-4 mr-2" />
          New task
        </Button>
        <div className="flex items-center border rounded-lg p-1 overflow-x-auto w-full sm:w-auto">
          <Button
            variant={viewMode === "list" ? "default" : "ghost"}
            size="sm"
            onClick={() => setViewMode("list")}
            className="h-8"
          >
            <List className="h-4 w-4" />
          </Button>
          <Button
            variant={viewMode === "board" ? "default" : "ghost"}
            size="sm"
            onClick={() => setViewMode("board")}
            className="h-8"
          >
            <Columns className="h-4 w-4" />
          </Button>
          <Button
            variant={viewMode === "card" ? "default" : "ghost"}
            size="sm"
            onClick={() => setViewMode("card")}
            className="h-8"
          >
            <LayoutGrid className="h-4 w-4" />
          </Button>
          <Button
            variant={viewMode === "gantt" ? "default" : "ghost"}
            size="sm"
            onClick={() => setViewMode("gantt")}
            className="h-8"
            title="Gantt chart"
            aria-label="Gantt chart"
          >
            <GanttChart className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {viewMode === "list" && (
        <TaskListView
          tasks={tasks}
          projectId={projectId}
          projectKey={projectKey}
          projectManagerEmployeeId={projectManagerEmployeeId}
          onUpdate={onTaskUpdate}
          inlineAddRequestId={inlineAddRequestId}
        />
      )}
      {viewMode === "board" && (
        <TaskBoard
          tasks={tasks}
          projectId={projectId}
          projectKey={projectKey}
          onTaskUpdate={onTaskUpdate}
        />
      )}
      {viewMode === "card" && (
        <TaskCardView
          tasks={tasks}
          projectId={projectId}
          projectKey={projectKey}
          onUpdate={onTaskUpdate}
        />
      )}
      {viewMode === "gantt" && (
        <TaskGanttLoader
          tasks={tasks}
          projectId={projectId}
          onTaskUpdate={onTaskUpdate}
        />
      )}
    </div>
  );
}

// Task Board Component
type TaskBoardState = Record<string, Task[]>;

const FALLBACK_TASK_COLUMNS = [
  { id: "backlog", label: "Backlog" },
  { id: "todo", label: "To Do" },
  { id: "in_progress", label: "In Progress" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" },
];

/** Legacy status names → current org status names (when statuses are loaded). */
const LEGACY_STATUS_ALIASES: Record<string, string[]> = {
  pending: ["backlog", "todo"],
  completed: ["done"],
};

function resolveTaskColumnId(
  status: string,
  columnIds: string[],
): string {
  const lower = status.toLowerCase();
  const exact = columnIds.find((id) => id.toLowerCase() === lower);
  if (exact) return exact;

  const aliases = LEGACY_STATUS_ALIASES[lower];
  if (aliases) {
    for (const alias of aliases) {
      const match = columnIds.find((id) => id.toLowerCase() === alias);
      if (match) return match;
    }
  }

  const other = columnIds.find((id) => id.toLowerCase() === "other");
  return other ?? columnIds[0] ?? status;
}

function buildTaskBoard(
  tasks: Task[],
  columnIds: string[],
): TaskBoardState {
  const board: TaskBoardState = {};
  for (const id of columnIds) board[id] = [];
  for (const task of tasks) {
    const col = resolveTaskColumnId(task.status, columnIds);
    if (board[col]) board[col].push(task);
    else if (board[columnIds[0]]) board[columnIds[0]].push(task);
  }
  return board;
}

function findTaskColumn(
  id: UniqueIdentifier,
  board: TaskBoardState,
  columnIds: string[],
): string | undefined {
  const sid = String(id);
  if (columnIds.includes(sid)) return sid;
  for (const [columnId, columnTasks] of Object.entries(board)) {
    if (columnTasks.some((t) => String(t.id) === sid)) return columnId;
  }
  return undefined;
}

function TaskKanbanCard({
  task,
  drag,
}: {
  task: Task;
  drag?: KanbanDragHandleBindings;
}) {
  return (
    <Card className="cursor-pointer border border-border bg-card shadow-none">
      <CardContent className="p-3">
        <div className="flex justify-between items-start mb-2">
          <div className="flex min-w-0 flex-1 items-start gap-1">
            <KanbanDragHandle label="Drag task" {...drag} />
            <h4 className="min-w-0 flex-1 font-semibold text-sm line-clamp-2">{task.title}</h4>
          </div>
          <div className="ml-2 shrink-0">
            {getStatusIconHelper(task.status)}
          </div>
        </div>
        {task.description && (
          <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
            {task.description}
          </p>
        )}
        <div className="flex justify-between items-center mt-2">
          <Badge
            variant={
              task.status === "completed" || task.status === "done"
                ? "default"
                : task.status === "in_progress"
                  ? "secondary"
                  : "outline"
            }
            className="text-[10px] px-1 py-0"
          >
            {task.status}
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}

function SortableTaskCard({
  task,
  projectId,
  projectKey,
}: {
  task: Task;
  projectId: number;
  projectKey?: string;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="min-w-0">
      <Link
        href={projectTaskHref(projectId, projectKey, task)}
        className="block no-underline text-inherit"
        draggable={false}
        onClick={(e) => {
          if (isDragging) e.preventDefault();
        }}
      >
        <TaskKanbanCard
          task={task}
          drag={{
            setActivatorNodeRef,
            attributes,
            listeners,
            isDragging,
          }}
        />
      </Link>
    </div>
  );
}

function TaskKanbanColumn({
  id,
  label,
  tasks: columnTasks,
  projectId,
  projectKey,
  statusSubtext,
}: {
  id: string;
  label: ReactNode;
  tasks: Task[];
  projectId: number;
  projectKey?: string;
  statusSubtext: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      className={`flex h-full w-72 shrink-0 flex-col overflow-y-auto rounded-none border border-border bg-card md:w-80 xl:min-w-[18rem] xl:flex-1 xl:max-w-sm ${isOver ? "border-primary/50 bg-primary/5" : ""
        }`}
    >
      <div className="shrink-0 border-b border-border px-3 py-2">
        <h3 className="text-sm font-medium text-foreground">{label}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">{statusSubtext}</p>
      </div>
      <div className="flex-1 p-2 min-h-0 overflow-y-auto">
        <SortableContext
          id={id}
          items={columnTasks.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-2 min-h-[80px]">
            {columnTasks.map((task) => (
              <SortableTaskCard
                key={task.id}
                task={task}
                projectId={projectId}
                projectKey={projectKey}
              />
            ))}
            {columnTasks.length === 0 && (
              <div className="border border-dashed border-border py-6 text-center text-sm italic text-muted-foreground">
                Drop here
              </div>
            )}
          </div>
        </SortableContext>
      </div>
    </div>
  );
}

function TaskBoard({
  tasks,
  projectId,
  projectKey,
  onTaskUpdate,
}: {
  tasks: Task[];
  projectId: number;
  projectKey?: string;
  onTaskUpdate: (taskUpdate?: Task) => void;
}) {
  const [statuses, setStatuses] = useState<TaskStatus[]>([]);
  const [localTasks, setLocalTasks] = useState<Task[]>(tasks);
  const [activeDragTask, setActiveDragTask] = useState<Task | null>(null);
  const originColumnRef = useRef<string | null>(null);

  useEffect(() => {
    setLocalTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    let cancelled = false;
    taskStatusesApi
      .getAll()
      .then((res) => {
        if (!cancelled) setStatuses(res.data ?? []);
      })
      .catch(() => {
        if (!cancelled) setStatuses([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const columns = useMemo(() => {
    if (statuses.length > 0) {
      return [...statuses]
        .sort(
          (a, b) =>
            WORKFLOW_CATEGORY_ORDER[a.category] -
            WORKFLOW_CATEGORY_ORDER[b.category] ||
            a.sort_order - b.sort_order ||
            a.id - b.id,
        )
        .map((s) => ({
          id: s.name,
          label: (
            <span className="flex items-center gap-2 capitalize">
              {s.name.replace(/_/g, " ")}
              <span className="text-xs font-normal text-muted-foreground">
                {WORKFLOW_CATEGORY_LABELS[s.category]}
              </span>
            </span>
          ),
        }));
    }
    return FALLBACK_TASK_COLUMNS;
  }, [statuses]);

  const columnIds = useMemo(() => columns.map((c) => c.id), [columns]);
  const statusByName = useMemo(() => {
    const map = new Map<string, TaskStatus>();
    for (const s of statuses) map.set(s.name.toLowerCase(), s);
    return map;
  }, [statuses]);

  const [board, setBoard] = useState<TaskBoardState>(() =>
    buildTaskBoard(tasks, columnIds),
  );
  const boardRef = useRef(board);
  boardRef.current = board;

  useEffect(() => {
    if (activeDragTask != null) return;
    setBoard(buildTaskBoard(localTasks, columnIds));
  }, [localTasks, columnIds, activeDragTask]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
  );

  const canonicalStatusName = useCallback(
    (columnId: string) => {
      const match = statusByName.get(columnId.toLowerCase());
      return match?.name ?? columnId;
    },
    [statusByName],
  );

  const handleDragStart = (event: DragStartEvent) => {
    const task = localTasks.find((t) => t.id === event.active.id);
    if (!task) return;
    setActiveDragTask(task);
    originColumnRef.current =
      findTaskColumn(event.active.id, boardRef.current, columnIds) ??
      resolveTaskColumnId(task.status, columnIds);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    setBoard((prev) => {
      const activeCol = findTaskColumn(active.id, prev, columnIds);
      const overCol = findTaskColumn(over.id, prev, columnIds);
      if (!activeCol || !overCol || activeCol === overCol) return prev;

      const activeItems = [...(prev[activeCol] ?? [])];
      const overItems = [...(prev[overCol] ?? [])];
      const activeIndex = activeItems.findIndex(
        (t) => String(t.id) === String(active.id),
      );
      if (activeIndex < 0) return prev;

      const [moved] = activeItems.splice(activeIndex, 1);
      const overIsColumn = columnIds.includes(String(over.id));
      let newIndex = overIsColumn
        ? overItems.length
        : overItems.findIndex((t) => String(t.id) === String(over.id));
      if (newIndex < 0) newIndex = overItems.length;
      overItems.splice(newIndex, 0, moved);

      return { ...prev, [activeCol]: activeItems, [overCol]: overItems };
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const fromColumn = originColumnRef.current;
    originColumnRef.current = null;

    if (!over || !fromColumn) {
      setActiveDragTask(null);
      return;
    }

    const currentBoard = boardRef.current;
    let toColumn = findTaskColumn(active.id, currentBoard, columnIds);

    if (toColumn === fromColumn && !columnIds.includes(String(over.id))) {
      const list = currentBoard[fromColumn] ?? [];
      const activeIndex = list.findIndex(
        (t) => String(t.id) === String(active.id),
      );
      const overIndex = list.findIndex((t) => String(t.id) === String(over.id));
      if (activeIndex >= 0 && overIndex >= 0 && activeIndex !== overIndex) {
        setBoard((prev) => ({
          ...prev,
          [fromColumn]: arrayMove(prev[fromColumn] ?? [], activeIndex, overIndex),
        }));
      }
      setActiveDragTask(null);
      return;
    }

    if (!toColumn) {
      toColumn = findTaskColumn(over.id, currentBoard, columnIds);
    }

    setActiveDragTask(null);
    if (!toColumn || toColumn === fromColumn) return;

    const task =
      localTasks.find((t) => String(t.id) === String(active.id)) ??
      currentBoard[toColumn]?.find((t) => String(t.id) === String(active.id));
    if (!task) return;

    const newStatus = canonicalStatusName(toColumn);
    if (task.status.toLowerCase() === newStatus.toLowerCase()) return;

    const oldStatus = task.status;
    setLocalTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: newStatus } : t)),
    );

    void (async () => {
      try {
        const updated = await projectsApi.updateTask(projectId, task.id, {
          status: newStatus,
        });
        setLocalTasks((prev) =>
          prev.map((t) =>
            t.id === task.id ? { ...t, ...updated } : t,
          ),
        );
        onTaskUpdate(updated);
      } catch (err) {
        console.error("Error updating task status", err);
        setLocalTasks((prev) =>
          prev.map((t) =>
            t.id === task.id ? { ...t, status: oldStatus } : t,
          ),
        );
      }
    })();
  };

  const handleDragCancel = () => {
    originColumnRef.current = null;
    setActiveDragTask(null);
    setBoard(buildTaskBoard(localTasks, columnIds));
  };

  return (
    <div className="flex min-h-[320px] h-full flex-col overflow-hidden rounded-md border border-border bg-card">
      <div className="flex flex-1 min-h-0 overflow-x-auto border-t">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <div className="flex h-full py-0">
            {columns.map((col) => {
              const columnTasks = board[col.id] ?? [];
              return (
                <TaskKanbanColumn
                  key={col.id}
                  id={col.id}
                  label={col.label}
                  tasks={columnTasks}
                  projectId={projectId}
                  projectKey={projectKey}
                  statusSubtext={`${columnTasks.length} task${columnTasks.length !== 1 ? "s" : ""
                    }`}
                />
              );
            })}
          </div>
          <DragOverlay>
            {activeDragTask ? <TaskKanbanCard task={activeDragTask} /> : null}
          </DragOverlay>
        </DndContext>
      </div>
    </div>
  );
}

// Task List View Component
const PROJECT_TASK_STATUS_OPTIONS = [
  { value: "pending", label: "Backlog" },
  { value: "todo", label: "To Do" },
  { value: "in_progress", label: "In Progress" },
  { value: "review", label: "Review" },
  { value: "completed", label: "Done" },
  { value: "blocked", label: "Blocked" },
] as const;

const PROJECT_TASK_PRIORITY_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "critical", label: "Critical" },
] as const;

function formatEmployeeName(employee?: Employee | null): string {
  if (!employee) return "—";
  return `${employee.first_name} ${employee.last_name}`.trim() || "—";
}

function taskStatusLabel(status?: string): string {
  if (!status) return "—";
  const match = PROJECT_TASK_STATUS_OPTIONS.find((o) => o.value === status);
  if (match) return match.label;
  return status.replace(/_/g, " ");
}

function TaskListView({
  tasks,
  projectId,
  projectKey,
  projectManagerEmployeeId,
  onUpdate,
  inlineAddRequestId = 0,
}: {
  tasks: Task[];
  projectId: number;
  projectKey?: string;
  projectManagerEmployeeId?: number | null;
  onUpdate: (taskUpdate?: Task) => void;
  inlineAddRequestId?: number;
}) {
  const router = useRouter();
  const [updatingTaskIds, setUpdatingTaskIds] = useState<Record<number, boolean>>(
    {},
  );

  // Visible list columns: key · title · status · priority · assignee · approver · due.
  const [columns, setColumns] = useState<
    {
      id: string;
      label: string;
      width?: string;
      headerClassName?: string;
      cellClassName?: string;
      align?: "left" | "right";
    }[]
  >([
    {
      id: "key",
      label: TASK_TABLE_COLUMN_LABELS.key,
      width: "w-[100px] !pl-2",
      cellClassName: "whitespace-nowrap overflow-hidden",
    },
    {
      id: "title",
      label: TASK_TABLE_COLUMN_LABELS.title,
      cellClassName: "max-w-0 w-full",
    },
    {
      id: "status",
      label: TASK_TABLE_COLUMN_LABELS.status,
      width: "w-[104px] sm:w-[140px]",
      cellClassName: "whitespace-nowrap overflow-hidden",
    },
    {
      id: "priority",
      label: TASK_TABLE_COLUMN_LABELS.priority,
      width: "w-[100px]",
      headerClassName: "hidden sm:table-cell",
      cellClassName: "hidden sm:table-cell whitespace-nowrap overflow-hidden",
    },
    {
      id: "assignee",
      label: TASK_TABLE_COLUMN_LABELS.assignee,
      width: "w-[96px] !px-1",
      cellClassName: "whitespace-nowrap overflow-hidden",
    },
    {
      id: "approver",
      label: TASK_TABLE_COLUMN_LABELS.approver,
      width: "w-[96px] !px-1",
      headerClassName: "hidden sm:table-cell",
      cellClassName: "hidden sm:table-cell whitespace-nowrap overflow-hidden",
    },
    {
      id: "end_date",
      label: TASK_TABLE_COLUMN_LABELS.deadline,
      width: "w-[130px]",
      headerClassName: "hidden sm:table-cell",
      cellClassName: "hidden sm:table-cell whitespace-nowrap overflow-hidden",
    },
  ]);

  const [selectedTasks, setSelectedTasks] = useState<Set<number>>(new Set());
  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const belowSm = useIsBelowSm();
  const {
    widths: columnWidths,
    setColumnWidth,
    resetColumnWidth,
    tableWidthStyle,
  } = useResizableTableColumns({
    storageKey: PROJECT_TASKS_COL_WIDTHS_KEY,
    defaults: PROJECT_TASKS_DEFAULT_COL_WIDTHS,
    enabled: true,
    titleColumnId: "title",
  });

  // Drag and Drop State
  const [draggedColumn, setDraggedColumn] = useState<string | null>(null);
  const [sortConfig, setSortConfig] = useState<{
    key: string;
    direction: "asc" | "desc";
  } | null>(null);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [showFilters, setShowFilters] = useState(false);
  const [inlineAddActive, setInlineAddActive] = useState(false);
  const [inlineTitle, setInlineTitle] = useState("");
  const [inlineAssignee, setInlineAssignee] = useState("unassigned");
  const [inlineApprover, setInlineApprover] = useState("unassigned");
  const [inlineDeadline, setInlineDeadline] = useState("");
  const [inlinePriority, setInlinePriority] = useState("medium");
  const [pendingTasks, setPendingTasks] = useState<Task[]>([]);

  useEffect(() => {
    if (projectManagerEmployeeId != null && inlineApprover === "unassigned") {
      setInlineApprover(String(projectManagerEmployeeId));
    }
  }, [projectManagerEmployeeId]);

  const mergedTasks = useMemo(() => {
    const persistedIds = new Set(tasks.map((task) => task.id));
    const pending = pendingTasks.filter((task) => !persistedIds.has(task.id));
    return [...pending, ...tasks];
  }, [pendingTasks, tasks]);

  useEffect(() => {
    setSelectedTasks(new Set());
  }, [mergedTasks]);

  useEffect(() => {
    if (inlineAddRequestId > 0) {
      setInlineAddActive(true);
    }
  }, [inlineAddRequestId]);

  const resetInlineAdd = () => {
    setInlineTitle("");
    setInlineAssignee("unassigned");
    setInlineApprover(
      projectManagerEmployeeId != null
        ? String(projectManagerEmployeeId)
        : "unassigned",
    );
    setInlineDeadline("");
    setInlinePriority("medium");
    setInlineAddActive(false);
  };

  const handleInlinePriorityChange = async (task: Task, value: string) => {
    const currentPriority = task.priority ?? "medium";
    if (value === currentPriority || task.id < 0) return;

    setUpdatingTaskIds((prev) => ({ ...prev, [task.id]: true }));
    try {
      const updated = await projectsApi.updateTask(projectId, task.id, {
        priority: value,
      });
      onUpdate(updated);
    } catch (err) {
      console.error("Failed to update task priority:", err);
      alert("Failed to update priority. Please try again.");
    } finally {
      setUpdatingTaskIds((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
    }
  };

  const handleInlineAssigneeChange = async (task: Task, value: string) => {
    const assignedId = value === "unassigned" ? null : parseInt(value, 10);
    if (task.assigned_employee_id === assignedId || task.id < 0) return;

    setUpdatingTaskIds((prev) => ({ ...prev, [task.id]: true }));
    try {
      const updated = await projectsApi.updateTask(projectId, task.id, {
        assigned_employee_id: assignedId,
      });
      onUpdate(updated);
    } catch (err) {
      console.error("Failed to update task assignee:", err);
      alert("Failed to update assignee. Please try again.");
    } finally {
      setUpdatingTaskIds((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
    }
  };

  const handleInlineApproverChange = async (task: Task, value: string) => {
    const approverId = value === "unassigned" ? null : parseInt(value, 10);
    if (task.approver_employee_id === approverId || task.id < 0) return;

    setUpdatingTaskIds((prev) => ({ ...prev, [task.id]: true }));
    try {
      const updated = await projectsApi.updateTask(projectId, task.id, {
        approver_employee_id: approverId,
      });
      onUpdate(updated);
    } catch (err) {
      console.error("Failed to update task approver:", err);
      alert("Failed to update approver. Please try again.");
    } finally {
      setUpdatingTaskIds((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
    }
  };

  const handleInlineStatusChange = async (task: Task, value: string) => {
    if (value === task.status || task.id < 0) return;

    setUpdatingTaskIds((prev) => ({ ...prev, [task.id]: true }));
    try {
      const updated = await projectsApi.updateTask(projectId, task.id, {
        status: value,
      });
      onUpdate(updated);
    } catch (err) {
      console.error("Failed to update task status:", err);
      alert(getApiErrorMessage(err, "Failed to update status. Please try again."));
    } finally {
      setUpdatingTaskIds((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
    }
  };

  const handleInlineCreateTask = async () => {
    const title = inlineTitle.trim();
    if (!title) return;

    const deadline = inlineDeadline || undefined;
    const assignedEmployeeId =
      inlineAssignee !== "unassigned" ? parseInt(inlineAssignee, 10) : null;
    const approverEmployeeId =
      inlineApprover !== "unassigned" ? parseInt(inlineApprover, 10) : null;
    const tempId = -Date.now();
    const now = new Date().toISOString();
    const optimisticTask: Task = {
      id: tempId,
      project_id: projectId,
      title,
      status: "backlog",
      priority: inlinePriority,
      assigned_employee_id: assignedEmployeeId,
      approver_employee_id: approverEmployeeId,
      end_date: deadline,
      created_at: now,
      updated_at: now,
    };

    setInlineTitle("");
    setInlineAssignee("unassigned");
    setInlineApprover(
      projectManagerEmployeeId != null
        ? String(projectManagerEmployeeId)
        : "unassigned",
    );
    setInlineDeadline("");
    setInlinePriority("medium");
    startTransition(() => {
      setPendingTasks((prev) => [optimisticTask, ...prev]);
    });

    try {
      const created = await projectsApi.createTask(projectId, {
        title,
        priority: inlinePriority,
        assigned_employee_id: assignedEmployeeId,
        approver_employee_id: approverEmployeeId,
        end_date: deadline,
      });
      setPendingTasks((prev) => prev.filter((task) => task.id !== tempId));
      onUpdate(created);
    } catch (err) {
      console.error("Failed to create task:", err);
      setPendingTasks((prev) => prev.filter((task) => task.id !== tempId));
      alert("Failed to create task. Please try again.");
    }
  };

  const confirmBulkDelete = async () => {
    if (selectedTasks.size === 0) return;
    setIsDeleting(true);
    try {
      await Promise.all(
        [...selectedTasks].map((taskId) =>
          projectsApi.deleteTask(projectId, taskId),
        ),
      );
      setSelectedTasks(new Set());
      setBulkDeleteDialogOpen(false);
      onUpdate();
    } catch (err) {
      console.error("Error deleting selected tasks:", err);
      alert("Failed to delete selected tasks. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [statuses, setStatuses] = useState<TaskStatus[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await employeesApi.getAll({
          employment_status: "active",
          limit: 500,
        });
        if (!cancelled) setEmployees(res.data);
      } catch {
        if (!cancelled) setEmployees([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await taskStatusesApi.getAll();
        if (!cancelled) setStatuses(res.data ?? []);
      } catch {
        if (!cancelled) setStatuses([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const orderedStatuses = useMemo(() => {
    if (statuses.length > 0) {
      return [...statuses].sort(
        (a, b) =>
          WORKFLOW_CATEGORY_ORDER[a.category] -
            WORKFLOW_CATEGORY_ORDER[b.category] ||
          a.sort_order - b.sort_order ||
          a.id - b.id,
      );
    }
    return [];
  }, [statuses]);

  const employeesById = useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees],
  );

  const getTaskKey = (task: Task) => {
    if (projectKey && task.number != null) return `${projectKey}-${task.number}`;
    if (task.number != null) return String(task.number);
    return "—";
  };

  const formatEmployeeName = (emp?: Employee | null) => {
    if (!emp) return "—";
    return [emp.first_name, emp.last_name].filter(Boolean).join(" ") || emp.email || "—";
  };

  const taskStatusLabel = (status: string) => {
    const match = statuses.find(
      (s) => s.name.toLowerCase() === status.toLowerCase(),
    );
    if (match) return match.name.replace(/_/g, " ");
    const fallback = PROJECT_TASK_STATUS_OPTIONS.find(
      (o) => o.value.toLowerCase() === status.toLowerCase(),
    );
    if (fallback) return fallback.label;
    return status.replace(/_/g, " ");
  };

  const getStatusOptionsForTask = (task: Task) => {
    const baseOptions =
      orderedStatuses.length > 0
        ? orderedStatuses.map((s) => ({
            value: s.name,
            label: s.name.replace(/_/g, " "),
          }))
        : PROJECT_TASK_STATUS_OPTIONS.map((o) => ({
            value: o.value,
            label: o.label,
          }));

    if (
      task.status &&
      !baseOptions.some(
        (o) => o.value.toLowerCase() === task.status.toLowerCase(),
      )
    ) {
      return [
        { value: task.status, label: taskStatusLabel(task.status) },
        ...baseOptions,
      ];
    }
    return baseOptions;
  };

  const statusMetaByName = useMemo(
    () => buildStatusMetaByName(statuses),
    [statuses],
  );

  const getSortValue = (task: Task, key: string) => {
    switch (key) {
      case "key":
        return getTaskKey(task);
      case "status":
        return statusWorkflowSortKey(task.status, statusMetaByName);
      case "assignee":
        return formatEmployeeName(
          task.assigned_employee_id != null
            ? employeesById.get(task.assigned_employee_id)
            : null,
        );
      case "approver":
        return formatEmployeeName(
          task.approver_employee_id != null
            ? employeesById.get(task.approver_employee_id)
            : null,
        );
      default:
        return task[key as keyof Task];
    }
  };

  const getFilterValue = (task: Task, columnId: string) => {
    if (columnId === "key") return getTaskKey(task);
    if (columnId === "assignee") {
      return formatEmployeeName(
        task.assigned_employee_id != null
          ? employeesById.get(task.assigned_employee_id)
          : null,
      );
    }
    if (columnId === "approver") {
      return formatEmployeeName(
        task.approver_employee_id != null
          ? employeesById.get(task.approver_employee_id)
          : null,
      );
    }
    if (columnId === "end_date") {
      return task.end_date
        ? new Date(task.end_date).toLocaleDateString()
        : "";
    }
    if (columnId === "status") return taskStatusLabel(task.status);
    return String(task[columnId as keyof Task] || "");
  };
  const toggleSelectAll = () => {
    if (processedTasks.length === 0) return;
    if (selectedTasks.size === processedTasks.length) {
      setSelectedTasks(new Set());
    } else {
      setSelectedTasks(new Set(processedTasks.map((t) => t.id)));
    }
  };

  const toggleSelect = (taskId: number) => {
    const newSelected = new Set(selectedTasks);
    if (newSelected.has(taskId)) {
      newSelected.delete(taskId);
    } else {
      newSelected.add(taskId);
    }
    setSelectedTasks(newSelected);
  };

  const handleSort = (columnId: string) => {
    setSortConfig((current) => {
      if (current?.key === columnId) {
        if (current.direction === "asc") {
          return { key: columnId, direction: "desc" };
        }
        return null;
      }
      return { key: columnId, direction: "asc" };
    });
  };

  const handleFilterChange = (columnId: string, value: string) => {
    setFilters((prev) => ({ ...prev, [columnId]: value }));
  };

  const handleDragStart = (e: React.DragEvent, columnId: string) => {
    setDraggedColumn(columnId);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleDrop = (e: React.DragEvent, targetColumnId: string) => {
    e.preventDefault();
    if (!draggedColumn || draggedColumn === targetColumnId) {
      setDraggedColumn(null);
      return;
    }

    const newColumns = [...columns];
    const draggedIdx = newColumns.findIndex((c) => c.id === draggedColumn);
    const targetIdx = newColumns.findIndex((c) => c.id === targetColumnId);

    if (draggedIdx !== -1 && targetIdx !== -1) {
      const [removed] = newColumns.splice(draggedIdx, 1);
      newColumns.splice(targetIdx, 0, removed);
      setColumns(newColumns);
    }
    setDraggedColumn(null);
  };

  // Processed Tasks (Filtered & Sorted)
  const processedTasks = useMemo(
    () =>
      [...mergedTasks]
        .filter((task) => {
          return columns.every((col) => {
            const filterValue = filters[col.id];
            if (!filterValue) return true;
            return getFilterValue(task, col.id)
              .toLowerCase()
              .includes(filterValue.toLowerCase());
          });
        })
        .sort((a, b) => {
          if (!sortConfig) {
            return compareTasksByDefaultOrder(a, b, statusMetaByName);
          }
          const { key, direction } = sortConfig;
          const valA = getSortValue(a, key);
          const valB = getSortValue(b, key);

          if (valA === valB) return 0;
          if (valA === undefined || valA === null || valA === "") return 1;
          if (valB === undefined || valB === null || valB === "") return -1;

          const compareRes = valA < valB ? -1 : 1;
          return direction === "asc" ? compareRes : -compareRes;
        }),
    [
      mergedTasks,
      columns,
      filters,
      sortConfig,
      employeesById,
      projectKey,
      statusMetaByName,
    ],
  );

  const renderCellContent = (task: Task, columnId: string) => {
    switch (columnId) {
      case "key":
        return (
          <span className="block whitespace-nowrap font-mono text-xs text-muted-foreground">
            {getTaskKey(task)}
          </span>
        );
      case "title":
        return (
          <span
            className="block truncate font-medium"
            title={task.title}
          >
            {task.title}
          </span>
        );
      case "status": {
        const statusOptions = getStatusOptionsForTask(task);
        return (
          <div onClick={(e) => e.stopPropagation()} className="shrink-0">
            <select
              value={task.status}
              onChange={(event) =>
                void handleInlineStatusChange(task, event.target.value)
              }
              disabled={!!updatingTaskIds[task.id] || task.id < 0}
              className={cn(
                listInlineSelectClassName,
                "w-[96px] sm:w-[120px] max-w-full capitalize text-xs",
              )}
              aria-label={`Status for ${task.title}`}
            >
              {statusOptions.map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                  className="capitalize"
                >
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        );
      }
      case "assignee": {
        const options = employees.map((employee) => ({
          id: employee.id,
          label: formatEmployeeName(employee),
        }));
        if (
          task.assigned_employee_id != null &&
          !options.some((option) => option.id === task.assigned_employee_id)
        ) {
          options.unshift({
            id: task.assigned_employee_id,
            label: `Employee #${task.assigned_employee_id}`,
          });
        }
        return (
          <TaskAssigneeAvatarSelect
            value={
              task.assigned_employee_id != null
                ? String(task.assigned_employee_id)
                : "unassigned"
            }
            options={options}
            onChange={(value) => void handleInlineAssigneeChange(task, value)}
            disabled={!!updatingTaskIds[task.id] || task.id < 0}
            ariaLabel={`Assignee for ${task.title}`}
          />
        );
      }
      case "approver": {
        const options = employees.map((employee) => ({
          id: employee.id,
          label: formatEmployeeName(employee),
        }));
        if (
          task.approver_employee_id != null &&
          !options.some((option) => option.id === task.approver_employee_id)
        ) {
          const known = employeesById.get(task.approver_employee_id);
          options.unshift({
            id: task.approver_employee_id,
            label: known
              ? formatEmployeeName(known)
              : `Employee #${task.approver_employee_id}`,
          });
        }
        return (
          <TaskAssigneeAvatarSelect
            value={
              task.approver_employee_id != null
                ? String(task.approver_employee_id)
                : "unassigned"
            }
            options={options}
            onChange={(value) => void handleInlineApproverChange(task, value)}
            disabled={!!updatingTaskIds[task.id] || task.id < 0}
            ariaLabel={`Approver for ${task.title}`}
          />
        );
      }
      case "end_date":
        return (
          <span className="block truncate text-sm text-muted-foreground">
            {formatTaskTableDate(task.end_date)}
          </span>
        );
      case "priority":
        return (
          <div onClick={(e) => e.stopPropagation()} className="shrink-0">
            <select
              value={task.priority ?? "medium"}
              onChange={(event) =>
                void handleInlinePriorityChange(task, event.target.value)
              }
              disabled={!!updatingTaskIds[task.id] || task.id < 0}
              className={cn(listInlineSelectClassName, "w-[90px] text-xs")}
              aria-label={`Priority for ${task.title}`}
            >
              {TASK_PRIORITY_OPTIONS.map((priority) => (
                <option key={priority} value={priority}>
                  {priority}
                </option>
              ))}
            </select>
          </div>
        );
      default:
        return null;
    }
  };

  const handleInlineAddCommit = () => {
    void handleInlineCreateTask();
    setInlineAddActive(false);
  };

  const allTasksSelected =
    processedTasks.length > 0 &&
    selectedTasks.size === processedTasks.length;
  const someTasksSelected =
    selectedTasks.size > 0 && selectedTasks.size < processedTasks.length;
  const headerChecked: boolean | "indeterminate" = allTasksSelected
    ? true
    : someTasksSelected
      ? "indeterminate"
      : false;

  const renderInlineAddRow = () => {
    if (!inlineAddActive) {
      return null;
    }
    return (
      <TaskListInlineAddRow
        active={inlineAddActive}
        hasData={() => hasInlineTaskDraft(inlineTitle)}
        onDismiss={resetInlineAdd}
        onCommit={handleInlineAddCommit}
        className={cn(inlineAddRowClassName, "h-11")}
      >
        <TableCell className="w-10 !px-2 py-0" />
        {columns.map((column) => (
          <TableCell
            key={`add-${column.id}`}
            className={cn(
              "py-0",
              column.width,
              column.headerClassName,
              column.cellClassName,
              column.align === "right" && "text-right",
            )}
          >
            {column.id === "title" ? (
              <TaskListInlineTitleInput
                value={inlineTitle}
                onChange={setInlineTitle}
                onSubmit={() => void handleInlineCreateTask()}
                onCancel={resetInlineAdd}
                autoFocus
              />
            ) : column.id === "status" ? (
              <span className="text-xs capitalize text-muted-foreground">
                backlog
              </span>
            ) : column.id === "assignee" ? (
              <Select
                value={inlineAssignee}
                onValueChange={setInlineAssignee}
              >
                <SelectTrigger
                  className={cn(
                    inlineTaskFieldClassName,
                    "h-7 w-7 justify-center p-0",
                  )}
                  onClick={(event) => event.stopPropagation()}
                  aria-label="New task assignee"
                >
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {employees.map((employee) => (
                    <SelectItem key={employee.id} value={String(employee.id)}>
                      {formatEmployeeName(employee)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : column.id === "approver" ? (
              <Select value={inlineApprover} onValueChange={setInlineApprover}>
                <SelectTrigger
                  className={cn(
                    inlineTaskFieldClassName,
                    "h-7 w-7 justify-center p-0",
                  )}
                  onClick={(event) => event.stopPropagation()}
                  aria-label="New task approver"
                >
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {employees.map((employee) => (
                    <SelectItem key={employee.id} value={String(employee.id)}>
                      {formatEmployeeName(employee)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : column.id === "end_date" ? (
              <Input
                type="date"
                value={inlineDeadline}
                onChange={(event) => setInlineDeadline(event.target.value)}
                className={cn(inlineTaskFieldClassName, "w-[120px]")}
                onClick={(event) => event.stopPropagation()}
                aria-label="New task deadline"
              />
            ) : column.id === "priority" ? (
              <select
                value={inlinePriority}
                onChange={(event) => setInlinePriority(event.target.value)}
                className={cn(
                  listInlineSelectClassName,
                  "w-[90px] capitalize text-xs",
                )}
                onClick={(event) => event.stopPropagation()}
                aria-label="New task priority"
              >
                {TASK_PRIORITY_OPTIONS.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>
            ) : null}
          </TableCell>
        ))}
      </TaskListInlineAddRow>
    );
  };

  return (
    <>
      {selectedTasks.size > 0 && (
        <div className="mb-4 flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-destructive text-xs font-semibold text-destructive-foreground">
              {selectedTasks.size}
            </span>
            <span className="text-sm font-medium text-foreground">
              {selectedTasks.size}{" "}
              {selectedTasks.size === 1 ? "task" : "tasks"} selected
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedTasks(new Set())}
              disabled={isDeleting}
            >
              Deselect all
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setBulkDeleteDialogOpen(true)}
              disabled={isDeleting}
              className="gap-1.5"
            >
              <Trash2 className="h-4 w-4" />
              <span>Delete Selected ({selectedTasks.size})</span>
            </Button>
          </div>
        </div>
      )}

      <Card>
        <CardHeader className="py-3 px-4 flex flex-row items-center justify-between space-y-0">
          <div className="text-sm font-medium text-muted-foreground">
            {processedTasks.length} task{processedTasks.length !== 1 && "s"}
          </div>
          <Button
            variant={showFilters ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setShowFilters(!showFilters)}
            className="h-8"
          >
            <Filter className="h-4 w-4 mr-2" />
            Filters
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <Table
            className="table-fixed"
            style={
              tableWidthStyle && !belowSm ? { width: tableWidthStyle } : undefined
            }
          >
            {belowSm ? null : (
            <colgroup>
              <col
                style={{
                  width:
                    columnWidths[SELECTION_COLUMN_ID] != null
                      ? `${columnWidths[SELECTION_COLUMN_ID]}px`
                      : undefined,
                }}
              />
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
            )}
            <TableHeader>
              <TableRow className="h-11">
                <TableHead className="relative w-10 !px-2 py-0">
                  <Checkbox
                    checked={headerChecked}
                    onCheckedChange={toggleSelectAll}
                    onClick={(e) => e.stopPropagation()}
                    disabled={processedTasks.length === 0}
                    aria-label="Select all tasks"
                  />
                  <ColumnResizeHandle
                    columnId={SELECTION_COLUMN_ID}
                    widths={columnWidths}
                    onResize={setColumnWidth}
                    onReset={resetColumnWidth}
                  />
                </TableHead>
                {columns.map((column) => (
                  <TableHead
                    key={column.id}
                    className={cn(
                      column.width,
                      column.headerClassName,
                      "relative cursor-pointer select-none py-0 whitespace-nowrap transition-colors hover:bg-muted/50 group",
                    )}
                    draggable
                    onDragStart={(e) => {
                      if (
                        (e.target as HTMLElement).closest(
                          '[role="separator"]',
                        )
                      ) {
                        e.preventDefault();
                        return;
                      }
                      handleDragStart(e, column.id);
                    }}
                    onDragOver={handleDragOver}
                    onDrop={(e) => handleDrop(e, column.id)}
                    onClick={() => handleSort(column.id)}
                  >
                    <div className="flex min-w-0 items-center gap-1">
                      <GripVertical
                        className="h-3 w-3 shrink-0 cursor-grab text-muted-foreground opacity-0 group-hover:opacity-100 active:cursor-grabbing"
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                      />
                      <span className={cn(column.id === "title" && "truncate")}>
                        {column.label}
                      </span>
                      {sortConfig?.key === column.id ? (
                        sortConfig.direction === "asc" ? (
                          <ArrowUp className="h-3 w-3 shrink-0" />
                        ) : (
                          <ArrowDown className="h-3 w-3 shrink-0" />
                        )
                      ) : !sortConfig && column.id === "status" ? (
                        <ArrowDown className="h-3 w-3 shrink-0" />
                      ) : (
                        <ArrowUpDown className="h-3 w-3 shrink-0 opacity-0 group-hover:opacity-30" />
                      )}
                    </div>
                    <ColumnResizeHandle
                      columnId={column.id}
                      widths={columnWidths}
                      onResize={setColumnWidth}
                      onReset={resetColumnWidth}
                    />
                  </TableHead>
                ))}
              </TableRow>
              {showFilters && (
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="w-10 p-2"></TableHead>
                  {columns.map((column) => (
                    <TableHead
                      key={`${column.id}-filter`}
                      className={cn("p-2", column.width, column.headerClassName)}
                    >
                      <Input
                        placeholder={`Filter...`}
                        value={filters[column.id] || ""}
                        onChange={(e) =>
                          handleFilterChange(column.id, e.target.value)
                        }
                        className="h-7 text-xs"
                        onClick={(e) => e.stopPropagation()}
                      />
                    </TableHead>
                  ))}
                </TableRow>
              )}
            </TableHeader>
            <TableBody>
              {renderInlineAddRow()}
              {processedTasks.length === 0 && !inlineAddActive ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + 1}
                    className="h-24 text-center text-muted-foreground"
                  >
                    No results found.
                  </TableCell>
                </TableRow>
              ) : (
                processedTasks.map((task) => (
                  <TableRow
                    key={task.id}
                    className={cn(
                      "h-11 hover:bg-muted/50",
                      selectedTasks.has(task.id) && "bg-accent",
                    )}
                  >
                    <TableCell
                      className="w-10 !px-2 py-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Checkbox
                        checked={selectedTasks.has(task.id)}
                        onCheckedChange={() => toggleSelect(task.id)}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Select ${task.title}`}
                      />
                    </TableCell>
                    {columns.map((column) => (
                      <TableCell
                        key={column.id}
                        className={cn(
                          "cursor-pointer py-0",
                          column.width,
                          column.cellClassName,
                        )}
                        onClick={() =>
                          router.push(
                            projectTaskHref(projectId, projectKey, task),
                          )
                        }
                      >
                        {renderCellContent(task, column.id)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

    <Dialog
      open={bulkDeleteDialogOpen}
      onOpenChange={setBulkDeleteDialogOpen}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete Selected Tasks</DialogTitle>
          <DialogDescription>
            Are you sure you want to delete{" "}
            <strong className="text-foreground">{selectedTasks.size}</strong>{" "}
            selected task{selectedTasks.size === 1 ? "" : "s"}? This action
            cannot be undone.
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
              : `Delete ${selectedTasks.size} Task${selectedTasks.size === 1 ? "" : "s"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}

// Task Card View Component
function TaskCardView({
  tasks,
  projectId,
  projectKey,
  onUpdate,
}: {
  tasks: Task[];
  projectId: number;
  projectKey?: string;
  onUpdate: (taskUpdate?: Task) => void;
}) {
  const [updatingTaskIds, setUpdatingTaskIds] = useState<Record<number, boolean>>({});
  const [statuses, setStatuses] = useState<TaskStatus[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await taskStatusesApi.getAll();
        if (!cancelled) setStatuses(res.data ?? []);
      } catch {
        if (!cancelled) setStatuses([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleStatusChange = async (task: Task, newStatus: string) => {
    if (newStatus === task.status || task.id < 0) return;
    setUpdatingTaskIds((prev) => ({ ...prev, [task.id]: true }));
    try {
      const updated = await projectsApi.updateTask(projectId, task.id, {
        status: newStatus,
      });
      onUpdate(updated);
    } catch (err) {
      console.error("Failed to update status:", err);
      alert(getApiErrorMessage(err, "Failed to update status. Please try again."));
    } finally {
      setUpdatingTaskIds((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
    }
  };

  const statusOptions =
    statuses.length > 0
      ? statuses.map((s) => ({
          value: s.name,
          label: s.name.replace(/_/g, " "),
        }))
      : PROJECT_TASK_STATUS_OPTIONS.map((o) => ({
          value: o.value,
          label: o.label,
        }));

  if (tasks.length === 0) {
    return (
      <Card>
        <CardContent className="pt-6">
          <p className="text-muted-foreground text-center">No tasks yet.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {tasks.map((task) => (
        <Link
          key={task.id}
          href={projectTaskHref(projectId, projectKey, task)}
        >
          <Card className="hover:shadow-md transition-shadow cursor-pointer h-full">
            <CardContent className="p-4">
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-2 flex-1">
                  {getStatusIconHelper(task.status)}
                  <h4 className="font-medium text-sm flex-1">{task.title}</h4>
                </div>
              </div>
              {task.description && (
                <p className="text-xs text-muted-foreground mt-2 line-clamp-3">
                  {task.description}
                </p>
              )}
              <div className="flex items-center justify-between mt-3">
                <div onClick={(e) => e.stopPropagation()}>
                  <select
                    value={task.status}
                    onChange={(e) =>
                      void handleStatusChange(task, e.target.value)
                    }
                    disabled={!!updatingTaskIds[task.id] || task.id < 0}
                    className={cn(
                      listInlineSelectClassName,
                      "w-[120px] text-xs h-6 px-1.5 py-0 capitalize",
                    )}
                    aria-label={`Status for ${task.title}`}
                  >
                    {(statusOptions.some(
                      (o) =>
                        o.value.toLowerCase() ===
                        (task.status || "").toLowerCase(),
                    )
                      ? statusOptions
                      : [
                          {
                            value: task.status,
                            label: task.status.replace(/_/g, " "),
                          },
                          ...statusOptions,
                        ]
                    ).map((o) => (
                      <option
                        key={o.value}
                        value={o.value}
                        className="capitalize"
                      >
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date(task.created_at).toLocaleDateString()}
                </span>
              </div>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}

// Helper function for status icons
function getStatusIconHelper(status: string) {
  switch (status) {
    case "completed":
    case "done":
      return <CheckCircle2 className="h-4 w-4 text-green-600 flex-shrink-0" />;
    case "in_progress":
      return <Clock className="h-4 w-4 text-yellow-600 flex-shrink-0" />;
    default:
      return <AlertCircle className="h-4 w-4 text-gray-400 flex-shrink-0" />;
  }
}

// Tree node interface for pages/views
interface TreeNode {
  name: string;
  children: TreeNode[];
  fullPath: string;
  isExpanded?: boolean;
}

// Pages Tree View Component
function PagesTreeView({ pagesViews }: { pagesViews: string[] }) {
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());

  // Build tree structure from pages/views array
  const buildTree = (pages: string[]): TreeNode[] => {
    const nodeMap = new Map<string, TreeNode>();
    const rootNodes = new Set<string>();

    // Process each page/view
    pages.forEach((page) => {
      // Handle both "->" and "->" with spaces
      const parts = page
        .split(/\s*->\s*/)
        .map((p) => p.trim())
        .filter((p) => p.length > 0);

      if (parts.length === 0) {
        // If no "->" separator, treat as a single root node
        if (!nodeMap.has(page)) {
          const node: TreeNode = {
            name: page,
            children: [],
            fullPath: page,
          };
          nodeMap.set(page, node);
          rootNodes.add(page);
        }
        return;
      }

      // Build nodes for each part of the path
      parts.forEach((part, index) => {
        // Build the path for this node
        const pathParts = parts.slice(0, index + 1);
        const path = pathParts.join(" -> ");

        // Skip if node already exists
        if (nodeMap.has(path)) return;

        // Create new node
        const node: TreeNode = {
          name: part,
          children: [],
          fullPath: path,
        };
        nodeMap.set(path, node);

        if (index === 0) {
          // Mark as root node
          rootNodes.add(path);
        } else {
          // Child node - find parent and add to it
          const parentPath = pathParts.slice(0, index).join(" -> ");
          const parent = nodeMap.get(parentPath);
          if (parent) {
            parent.children.push(node);
          }
        }
      });
    });

    // Sort children alphabetically and return sorted root nodes
    const sortTree = (nodes: TreeNode[]): TreeNode[] => {
      return nodes
        .map((node) => ({
          ...node,
          children: sortTree(node.children),
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
    };

    // Return only root nodes, sorted
    return sortTree(
      Array.from(rootNodes)
        .map((path) => nodeMap.get(path))
        .filter((node): node is TreeNode => node !== undefined),
    );
  };

  const tree = buildTree(pagesViews);

  // Toggle node expansion
  const toggleNode = (path: string) => {
    const newExpanded = new Set(expandedNodes);
    if (newExpanded.has(path)) {
      newExpanded.delete(path);
    } else {
      newExpanded.add(path);
    }
    setExpandedNodes(newExpanded);
  };

  // Render tree node recursively
  const renderTreeNode = (node: TreeNode, level: number = 0) => {
    const hasChildren = node.children.length > 0;
    const isExpanded = expandedNodes.has(node.fullPath);
    const indent = level * 20;

    return (
      <div key={node.fullPath} className="select-none">
        <div
          className="flex items-center py-2 px-3 hover:bg-muted rounded-md transition-colors group cursor-pointer"
          style={{ paddingLeft: `${indent + 12}px` }}
          onClick={() => hasChildren && toggleNode(node.fullPath)}
        >
          {hasChildren ? (
            <button
              type="button"
              className="mr-1 flex-shrink-0 text-gray-400 hover:text-muted-foreground"
              onClick={(e) => {
                e.stopPropagation();
                toggleNode(node.fullPath);
              }}
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>
          ) : (
            <div className="w-5 mr-1 flex-shrink-0" /> // Spacer for alignment
          )}
          {hasChildren ? (
            <Folder className="h-4 w-4 text-blue-500 mr-2 flex-shrink-0" />
          ) : (
            <File className="h-4 w-4 text-gray-400 mr-2 flex-shrink-0" />
          )}
          <span className="text-sm text-foreground font-medium">{node.name}</span>
          {node.fullPath.includes(" -> ") && (
            <span className="text-xs text-gray-400 ml-2 opacity-0 group-hover:opacity-100 transition-opacity">
              ({node.fullPath})
            </span>
          )}
        </div>
        {hasChildren && isExpanded && (
          <div
            className="border-l border-border ml-6"
            style={{ marginLeft: `${indent + 24}px` }}
          >
            {node.children.map((child) => renderTreeNode(child, level + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="border border-border rounded-lg bg-background">
      <div className="p-3 space-y-1">
        {tree.length === 0 ? (
          <div className="text-sm text-muted-foreground py-2">No pages/views</div>
        ) : (
          tree.map((node) => renderTreeNode(node))
        )}
      </div>
    </div>
  );
}

// Commits View Component
function CommitsView({ projectId }: { projectId: number }) {
  const [commits, setCommits] = useState<GitHubCommit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [repository, setRepository] = useState<{
    owner: string;
    name: string;
    branch: string;
  } | null>(null);

  useEffect(() => {
    const fetchCommits = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await integrationsApi.getGitHubCommits(projectId);
        setCommits(data.data);
        setRepository(data.repository);
      } catch (err) {
        console.error("Error fetching commits:", err);
        setError(
          err instanceof Error ? err.message : "Failed to fetch commits",
        );
      } finally {
        setLoading(false);
      }
    };

    fetchCommits();
  }, [projectId]);

  if (loading) {
    return (
      <Card>
        <CardContent className="pt-6 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GitBranch className="h-5 w-5" />
            GitHub Commits
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <p className="text-muted-foreground mb-2">
              No GitHub integration configured
            </p>
            <p className="text-sm text-muted-foreground mb-4">
              Configure GitHub integration in the Integrations tab to view
              commits
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <GitBranch className="h-5 w-5" />
            GitHub Commits
          </CardTitle>
          {repository && (
            <Badge variant="outline" className="font-mono text-xs">
              <Github className="h-3 w-3 mr-1" />
              {repository.owner}/{repository.name} ({repository.branch})
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {commits.length === 0 ? (
          <p className="text-muted-foreground text-center py-8">No commits found</p>
        ) : (
          <div className="space-y-4">
            {commits.map((commit) => (
              <div
                key={commit.sha}
                className="border rounded-lg p-4 hover:bg-muted transition-colors"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <p className="font-medium text-sm mb-1">
                      {commit.commit.message.split("\n")[0]}
                    </p>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      {commit.author && (
                        <div className="flex items-center gap-1">
                          <User className="h-3 w-3" />
                          <span>{commit.author.login}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        <span>
                          {new Date(
                            commit.commit.author.date,
                          ).toLocaleDateString()}
                        </span>
                      </div>
                      <code className="bg-muted px-1.5 py-0.5 rounded font-mono">
                        {commit.sha.substring(0, 7)}
                      </code>
                    </div>
                  </div>
                  <a
                    href={commit.html_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:text-blue-700"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Integrations View Component
function IntegrationsView({ projectId }: { projectId: number }) {
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [loading, setLoading] = useState(true);
  const [showGitHubDialog, setShowGitHubDialog] = useState(false);

  useEffect(() => {
    fetchIntegrations();
  }, [projectId]);

  const fetchIntegrations = async () => {
    try {
      setLoading(true);
      const data = await integrationsApi.getAll(projectId);
      setIntegrations(data.data);
    } catch (err) {
      console.error("Error fetching integrations:", err);
    } finally {
      setLoading(false);
    }
  };

  const githubIntegration = integrations.find(
    (i) => i.integration_type === "github",
  );

  if (loading) {
    return (
      <Card>
        <CardContent className="pt-6 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Integrations</CardTitle>
            {!githubIntegration && (
              <Button onClick={() => setShowGitHubDialog(true)} size="sm">
                <Plus className="h-4 w-4 mr-2" />
                Add Integration
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* GitHub Integration Card */}
            <div
              className={`border rounded-lg p-4 ${githubIntegration ? "bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-800" : "bg-muted"}`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-black flex items-center justify-center">
                    <Github className="h-6 w-6 text-white" />
                  </div>
                  <div>
                    <h3 className="font-medium">GitHub</h3>
                    <p className="text-xs text-muted-foreground">
                      {githubIntegration ? "Connected" : "Not connected"}
                    </p>
                  </div>
                </div>
                {githubIntegration ? (
                  <Badge variant="default" className="bg-green-600">
                    <CheckCircle2 className="h-3 w-3 mr-1" />
                    Active
                  </Badge>
                ) : (
                  <Badge variant="outline">Inactive</Badge>
                )}
              </div>
              {githubIntegration && (
                <div className="mt-3 pt-3 border-t text-sm space-y-1">
                  <p className="font-mono text-xs text-muted-foreground">
                    {githubIntegration.config.repo_owner}/
                    {githubIntegration.config.repo_name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Branch: {githubIntegration.config.branch || "main"}
                  </p>
                </div>
              )}
              <div className="mt-3 flex gap-2">
                {githubIntegration ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onClick={() => setShowGitHubDialog(true)}
                    >
                      <Edit className="h-3 w-3 mr-1" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onClick={async () => {
                        if (
                          confirm("Are you sure you want to disconnect GitHub?")
                        ) {
                          try {
                            await integrationsApi.delete(
                              projectId,
                              githubIntegration.id,
                            );
                            fetchIntegrations();
                          } catch (err) {
                            console.error("Error deleting integration:", err);
                          }
                        }
                      }}
                    >
                      Disconnect
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={() => setShowGitHubDialog(true)}
                  >
                    Connect
                  </Button>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <GitHubIntegrationDialog
        open={showGitHubDialog}
        onOpenChange={setShowGitHubDialog}
        projectId={projectId}
        existingIntegration={githubIntegration}
        onSuccess={() => {
          fetchIntegrations();
          setShowGitHubDialog(false);
        }}
      />
    </div>
  );
}

// GitHub Integration Dialog Component
function GitHubIntegrationDialog({
  open,
  onOpenChange,
  projectId,
  existingIntegration,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: number;
  existingIntegration?: Integration;
  onSuccess: () => void;
}) {
  const [repoOwner, setRepoOwner] = useState(
    existingIntegration?.config.repo_owner || "",
  );
  const [repoName, setRepoName] = useState(
    existingIntegration?.config.repo_name || "",
  );
  const [accessToken, setAccessToken] = useState(
    existingIntegration?.config.access_token || "",
  );
  const [branch, setBranch] = useState(
    existingIntegration?.config.branch || "main",
  );
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const handleTest = async () => {
    if (!repoOwner || !repoName) {
      setTestResult({
        success: false,
        message: "Repository owner and name are required",
      });
      return;
    }

    try {
      setTesting(true);
      setTestResult(null);
      const result = await integrationsApi.testGitHub({
        repo_owner: repoOwner,
        repo_name: repoName,
        access_token: accessToken || undefined,
      });

      if (result.success) {
        setTestResult({
          success: true,
          message: `Successfully connected to ${result.repository?.full_name}`,
        });
      } else {
        setTestResult({
          success: false,
          message: result.error || "Failed to connect to repository",
        });
      }
    } catch (err) {
      setTestResult({
        success: false,
        message:
          err instanceof Error ? err.message : "Failed to test connection",
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    if (!repoOwner || !repoName) {
      setTestResult({
        success: false,
        message: "Repository owner and name are required",
      });
      return;
    }

    try {
      setSaving(true);
      await integrationsApi.save(projectId, {
        integration_type: "github",
        config: {
          repo_owner: repoOwner,
          repo_name: repoName,
          access_token: accessToken || undefined,
          branch,
        },
        is_active: true,
      });
      onSuccess();
    } catch (err) {
      setTestResult({
        success: false,
        message:
          err instanceof Error ? err.message : "Failed to save integration",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Github className="h-5 w-5" />
            GitHub Integration
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="repo-owner">Repository Owner</Label>
            <Input
              id="repo-owner"
              value={repoOwner}
              onChange={(e) => setRepoOwner(e.target.value)}
              placeholder="octocat"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="repo-name">Repository Name</Label>
            <Input
              id="repo-name"
              value={repoName}
              onChange={(e) => setRepoName(e.target.value)}
              placeholder="Hello-World"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="branch">Branch</Label>
            <Input
              id="branch"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              placeholder="main"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="access-token">
              Access Token{" "}
              <span className="text-xs text-muted-foreground">
                (Optional for public repos)
              </span>
            </Label>
            <Input
              id="access-token"
              type="password"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder="ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
            />
            <p className="text-xs text-muted-foreground">
              Generate a personal access token at{" "}
              <a
                href="https://github.com/settings/tokens"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline"
              >
                github.com/settings/tokens
              </a>
            </p>
          </div>

          {testResult && (
            <div
              className={`p-3 rounded-lg text-sm ${testResult.success
                  ? "bg-green-50 text-green-800 border border-green-200"
                  : "bg-red-50 text-red-800 border border-red-200"
                }`}
            >
              {testResult.message}
            </div>
          )}

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleTest}
              disabled={testing || !repoOwner || !repoName}
              className="flex-1"
            >
              {testing ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Test Connection
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving || !repoOwner || !repoName}
              className="flex-1"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              {existingIntegration ? "Update" : "Save"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
