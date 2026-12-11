"use client";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export type TaskAssigneeOption = {
  id: number;
  label: string;
};

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

/**
 * Compact assignee control: circular initials avatar with a transparent native
 * <select> overlaid so existing reassignment handlers keep working.
 */
export function TaskAssigneeAvatarSelect({
  value,
  options,
  onChange,
  disabled = false,
  ariaLabel,
  unassignedLabel = "Unassigned",
}: {
  value: string;
  options: TaskAssigneeOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  ariaLabel?: string;
  unassignedLabel?: string;
}) {
  const selected =
    value === "unassigned"
      ? null
      : options.find((option) => String(option.id) === value) ?? null;
  const displayName = selected?.label?.trim() || unassignedLabel;
  const unassigned = !selected;

  return (
    <div
      className="relative h-7 w-7 shrink-0"
      title={displayName}
      onClick={(event) => event.stopPropagation()}
    >
      <Avatar
        className={cn(
          "h-7 w-7 text-[10px] font-semibold",
          unassigned && "border border-dashed border-muted-foreground/50 bg-transparent",
        )}
      >
        <AvatarFallback
          className={cn(
            "text-[10px]",
            unassigned
              ? "bg-transparent text-transparent"
              : "bg-muted text-foreground",
          )}
        >
          {unassigned ? "" : initialsFromName(displayName)}
        </AvatarFallback>
      </Avatar>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        aria-label={ariaLabel}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      >
        <option value="unassigned">{unassignedLabel}</option>
        {options.map((option) => (
          <option key={option.id} value={String(option.id)}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
