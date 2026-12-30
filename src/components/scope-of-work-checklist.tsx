"use client";

import React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { DealScopeOption } from "@/lib/api";
import { AlertCircle, Loader2 } from "lucide-react";

export interface ScopeOfWorkChecklistProps {
  options: DealScopeOption[];
  loading: boolean;
  error: string | null;
  loaded: boolean;
  selected: string[];
  disabled?: boolean;
  idPrefix: string;
  errorSuffix?: string;
  onToggle: (value: string, checked: boolean) => void;
  onRetry: () => void | Promise<void>;
}

export function ScopeOfWorkChecklist({
  options,
  loading,
  error,
  loaded,
  selected,
  disabled = false,
  idPrefix,
  errorSuffix,
  onToggle,
  onRetry,
}: ScopeOfWorkChecklistProps) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading scope options…
      </div>
    );
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Could not load scope options</AlertTitle>
        <AlertDescription className="space-y-2">
          <p>
            {error}
            {errorSuffix ? ` ${errorSuffix}` : ""}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void onRetry()}
            disabled={disabled}
          >
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (!loaded) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 gap-2 rounded-md border border-border p-3 sm:grid-cols-2">
      {options.map((option) => {
        const id = `${idPrefix}-${option.value
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")}`;
        const checked = selected.includes(option.value);
        return (
          <label
            key={option.value}
            htmlFor={id}
            className="flex min-w-0 cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-muted/60"
          >
            <Checkbox
              id={id}
              checked={checked}
              disabled={disabled}
              onCheckedChange={(next) => onToggle(option.value, Boolean(next))}
            />
            <span className="truncate">{option.label}</span>
          </label>
        );
      })}
    </div>
  );
}
