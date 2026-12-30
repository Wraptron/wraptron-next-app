"use client";

import React from "react";
import Link from "next/link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { DealProjectSummary } from "@/lib/api";
import { formatWonProjectMessage } from "@/lib/deal-stage";
import { CheckCircle2, X } from "lucide-react";

export interface WonProjectBannerProps {
  project: DealProjectSummary;
  onDismiss?: () => void;
}

export function WonProjectBanner({
  project,
  onDismiss,
}: WonProjectBannerProps) {
  return (
    <Alert className="mb-4">
      <CheckCircle2 className="h-4 w-4" />
      <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-sm text-foreground">
          {formatWonProjectMessage(project)}{" "}
          <Link
            href={`/projects/${project.id}`}
            className="font-medium text-primary underline underline-offset-4"
          >
            View project
          </Link>
        </span>
        {onDismiss && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6 shrink-0 self-end sm:self-auto"
            aria-label="Dismiss message"
            onClick={onDismiss}
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
