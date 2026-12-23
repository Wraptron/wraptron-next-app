"use client";

import {
  getTargetDateStatus,
  targetDateStatusClassName,
} from "@/lib/target-date-status";
import { cn } from "@/lib/utils";

/** Small inline label for project target countdown / overdue. Hidden → null. */
export function TargetDateStatusLabel({
  targetDate,
  projectStatus,
  className,
}: {
  targetDate: string | Date | null | undefined;
  projectStatus: string | null | undefined;
  className?: string;
}) {
  const status = getTargetDateStatus(targetDate, projectStatus);
  if (status.state === "hidden") return null;

  return (
    <span
      className={cn(
        "text-xs whitespace-nowrap",
        targetDateStatusClassName(status.state),
        className,
      )}
    >
      {status.label}
    </span>
  );
}
