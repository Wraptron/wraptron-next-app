"use client";

import React from "react";
import { Badge } from "@/components/ui/badge";

export interface DealScopeBadgesProps {
  values?: string[] | null;
  labelFor: (value: string) => string;
  emptyLabel?: string;
}

export function DealScopeBadges({
  values,
  labelFor,
  emptyLabel = "Not set",
}: DealScopeBadgesProps) {
  const list = Array.isArray(values) ? values : [];

  if (list.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">{emptyLabel}</p>
    );
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {list.map((value) => (
        <Badge key={value} variant="secondary" className="font-normal">
          {labelFor(value)}
        </Badge>
      ))}
    </div>
  );
}
