"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface QualificationProgressBarProps {
  filledCount: number;
  totalCount: number;
  progressPercent: number;
  size?: "sm" | "md";
}

export function QualificationProgressBar({
  filledCount,
  totalCount,
  progressPercent,
  size = "md",
}: QualificationProgressBarProps) {
  return (
    <div
      className={cn(
        "w-full overflow-hidden rounded-full bg-muted",
        size === "sm" ? "h-1.5" : "h-2",
      )}
      role="progressbar"
      aria-valuenow={filledCount}
      aria-valuemin={0}
      aria-valuemax={totalCount}
      aria-label="Qualification completeness"
    >
      <div
        className="h-full rounded-full bg-primary transition-all duration-300"
        style={{ width: `${progressPercent}%` }}
      />
    </div>
  );
}
