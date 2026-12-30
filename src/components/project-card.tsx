"use client";

import Link from "next/link";
import type { Project } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProjectTaskCompletion } from "@/components/project-task-completion";
import { TargetDateStatusLabel } from "@/components/target-date-status-label";
import { formatProjectDate } from "@/lib/format-date";

/** Locale-based formatter kept for target_date (and similar date-only fields). */
export const formatTargetDate = (dateString?: string) => {
  if (!dateString) return "Not set";
  try {
    return new Date(dateString).toLocaleDateString();
  } catch {
    return "Invalid date";
  }
};

export const formatProjectManager = (project: Project) => {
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

export const formatProjectSponsor = (project: Project) => {
  const sponsorName = [project.sponsor_first_name, project.sponsor_last_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  return sponsorName || project.sponsor_email?.trim() || "—";
};

export const getStatusColor = (status?: string) => {
  const colors = {
    active: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
    completed: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
    pending:
      "bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300",
    inactive: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  };
  return (
    colors[status?.toLowerCase() as keyof typeof colors] ||
    "bg-muted text-muted-foreground"
  );
};

export interface ProjectCardProps {
  project: Project;
  showSponsor?: boolean;
  fromSupport?: boolean;
}

export const ProjectCard = ({
  project,
  showSponsor = false,
  fromSupport = false,
}: ProjectCardProps) => {
  const managerName = formatProjectManager(project);
  const sponsorName = showSponsor ? formatProjectSponsor(project) : "";
  const href = fromSupport
    ? `/projects/${project.id.toString()}?from=support`
    : `/projects/${project.id.toString()}`;

  return (
    <Link href={href} className="group block h-full no-underline">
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
            {showSponsor && (
              <div className="flex justify-between gap-2">
                <span className="shrink-0">Sponsor:</span>
                <span className="truncate text-right" title={sponsorName}>
                  {sponsorName}
                </span>
              </div>
            )}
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
