/**
 * Calendar-day countdown / overdue status for a project target date.
 * Pure render-time helper — nothing is stored. Reusable later for task end_date.
 */

export type TargetDateState =
  | "future"
  | "soon"
  | "today"
  | "overdue"
  | "none"
  | "hidden";

export type TargetDateStatus = {
  state: TargetDateState;
  days: number;
  label: string;
};

/**
 * Project statuses that suppress the target-date indicator.
 * Match case-insensitively after trim.
 *
 * NOTE: Hiding Maintainence needs approver confirmation before release.
 */
export const TARGET_DATE_HIDDEN_STATUSES = ["archived", "maintainence"] as const;

const MS_PER_DAY = 86_400_000;

const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Parse YYYY-MM-DD (prefix of midnight ISO allowed). Returns null if invalid. */
export function parseCalendarDateParts(
  value: string | Date | null | undefined,
): { y: number; m: number; d: number } | null {
  if (value == null || value === "") return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return {
      y: value.getUTCFullYear(),
      m: value.getUTCMonth() + 1,
      d: value.getUTCDate(),
    };
  }

  const trimmed = String(value).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!match) return null;

  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return null;
  }
  // Reject impossible dates (e.g. 2026-02-30) by round-tripping UTC.
  const utc = Date.UTC(y, m - 1, d);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() + 1 !== m ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return { y, m, d };
}

function calendarDayNumber(parts: { y: number; m: number; d: number }): number {
  return Date.UTC(parts.y, parts.m - 1, parts.d) / MS_PER_DAY;
}

/** Today's calendar date in Asia/Kolkata derived from `today`. */
export function istCalendarDateParts(today: Date): {
  y: number;
  m: number;
  d: number;
} {
  const formatted = IST_DATE_FORMATTER.format(today); // en-CA → YYYY-MM-DD
  const parts = parseCalendarDateParts(formatted);
  if (!parts) {
    // Fallback should never hit for a valid Date.
    return {
      y: today.getUTCFullYear(),
      m: today.getUTCMonth() + 1,
      d: today.getUTCDate(),
    };
  }
  return parts;
}

function isHiddenStatus(
  projectStatus: string | null | undefined,
  hiddenStatuses: readonly string[],
): boolean {
  if (projectStatus == null) return false;
  const key = projectStatus.trim().toLowerCase();
  if (!key) return false;
  return hiddenStatuses.some((s) => s === key);
}

function dayLabel(n: number, unit: "left" | "overdue"): string {
  const noun = Math.abs(n) === 1 ? "day" : "days";
  if (unit === "left") return `${n} ${noun} left`;
  return `${n} ${noun} overdue`;
}

export function getTargetDateStatus(
  targetDate: string | Date | null | undefined,
  projectStatus: string | null | undefined,
  today: Date = new Date(),
  hiddenStatuses: readonly string[] = TARGET_DATE_HIDDEN_STATUSES,
): TargetDateStatus {
  if (isHiddenStatus(projectStatus, hiddenStatuses)) {
    return { state: "hidden", days: 0, label: "" };
  }

  const targetParts = parseCalendarDateParts(targetDate);
  if (!targetParts) {
    return { state: "none", days: 0, label: "No target date" };
  }

  const todayParts = istCalendarDateParts(today);
  const days = calendarDayNumber(targetParts) - calendarDayNumber(todayParts);

  if (days > 7) {
    return { state: "future", days, label: dayLabel(days, "left") };
  }
  if (days >= 1) {
    return { state: "soon", days, label: dayLabel(days, "left") };
  }
  if (days === 0) {
    return { state: "today", days: 0, label: "Due today" };
  }
  const overdue = Math.abs(days);
  return { state: "overdue", days: overdue, label: dayLabel(overdue, "overdue") };
}

/** Tailwind classes for the status label (text always accompanies colour). */
export function targetDateStatusClassName(state: TargetDateState): string {
  switch (state) {
    case "overdue":
      return "text-red-600 dark:text-red-400";
    case "soon":
    case "today":
      return "text-amber-600 dark:text-amber-400";
    case "none":
      return "text-muted-foreground";
    case "future":
      return "text-muted-foreground";
    case "hidden":
      return "";
    default:
      return "text-muted-foreground";
  }
}
