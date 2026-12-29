"use client";

import React, { useCallback, useEffect, useMemo } from "react";
import useSWR from "swr";
import { RefreshCw, AlertCircle } from "lucide-react";
import {
  getApiErrorMessage,
  projectStatusesApi,
} from "@/lib/api";
import { buildSwrKey } from "@/lib/swr";
import { useOrganization } from "@/contexts/organization-context";
import { usePageTitle } from "@/contexts/page-title-context";
import { PageShell } from "@/components/page-shell";
import { ProjectCard } from "@/components/project-card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  fetchAllProjects,
  filterSupportProjects,
} from "@/lib/project-support";
import { sortProjectsByDefaultOrder } from "@/lib/project-list-order";

export default function ProjectsSupportPage() {
  const { setTitle } = usePageTitle();
  const { activeOrg } = useOrganization();
  const orgId = activeOrg?.id != null ? Number(activeOrg.id) : 0;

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

  const { data: statusesRes } = useSWR(
    buildSwrKey("/api/project-statuses", orgId),
    () => projectStatusesApi.getAll(),
    { dedupingInterval: 10000 },
  );

  const loading = !allProjects && !projectsErr && projectsLoading;
  const error = projectsErr
    ? getApiErrorMessage(projectsErr, "Failed to load support projects.")
    : null;

  const sortedProjects = useMemo(() => {
    if (error || !allProjects) return [];
    const supportOnly = filterSupportProjects(allProjects);
    return sortProjectsByDefaultOrder(supportOnly, statusesRes?.data ?? []);
  }, [allProjects, error, statusesRes?.data]);

  const handleRefresh = useCallback(() => {
    void mutateProjects();
  }, [mutateProjects]);

  return (
    <PageShell fill className="bg-background text-foreground">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Support</h1>
          <p className="text-sm text-muted-foreground">
            {loading
              ? "Loading…"
              : error
                ? "Unable to load support projects"
                : `${sortedProjects.length} support project${
                    sortedProjects.length === 1 ? "" : "s"
                  } in Priority Support / Maintenance or with Support & Maintenance scope`}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={loading || projectsValidating}
          className="self-start sm:self-auto"
        >
          <RefreshCw
            className={`mr-2 h-4 w-4 ${
              loading || projectsValidating ? "animate-spin" : ""
            }`}
          />
          Refresh
        </Button>
      </div>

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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 [&>*]:min-w-0">
          {sortedProjects.map((project) => (
            <ProjectCard key={project.id} project={project} showSponsor />
          ))}
        </div>
      )}
    </PageShell>
  );
}
