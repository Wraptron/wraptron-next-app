const IST_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET = "+05:30";

const IST_INPUT_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: IST_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const IST_DISPLAY_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TIMEZONE,
  dateStyle: "medium",
  timeStyle: "short",
});

const DATETIME_LOCAL_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Formats a Date as "YYYY-MM-DDTHH:mm" in Asia/Kolkata for
 * <input type="datetime-local">, independent of the browser timezone.
 */
export function formatIstDateTimeInput(date: Date = new Date()): string {
  const parts = IST_INPUT_FORMATTER.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";

  const year = get("year");
  const month = get("month");
  const day = get("day");
  const rawHour = get("hour");
  const hour = rawHour === "24" ? "00" : rawHour;
  const minute = get("minute");

  if (!year || !month || !day || !hour || !minute) {
    return "";
  }

  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/**
 * Parses a "YYYY-MM-DDTHH:mm" (or ":ss") string entered in Asia/Kolkata time
 * and converts it to a UTC ISO-8601 string. Returns null for empty/invalid input.
 */
export function parseIstDateTimeInputToIso(value: string): string | null {
  const trimmed = value.trim();
  const match = DATETIME_LOCAL_PATTERN.exec(trimmed);
  if (!match) return null;

  const [, yearStr, monthStr, dayStr, hourStr, minuteStr, secondStr = "00"] =
    match;
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const hour = Number(hourStr);
  const minute = Number(minuteStr);
  const second = Number(secondStr);

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  // Reject impossible calendar dates such as 2026-02-30.
  const calendarCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    return null;
  }

  const parsed = new Date(
    `${yearStr}-${monthStr}-${dayStr}T${hourStr}:${minuteStr}:${secondStr}${IST_OFFSET}`,
  );
  if (Number.isNaN(parsed.getTime())) return null;

  return parsed.toISOString();
}

export type ActivityDateValidationResult =
  | { ok: true; iso: string }
  | { ok: false; error: string };

/**
 * Validates a completed activity's date/time input in Asia/Kolkata.
 * Allows past dates and current time; blocks future timestamps.
 */
export function validateActivityDateTimeInput(
  value: string,
  now: Date = new Date(),
): ActivityDateValidationResult {
  const trimmed = value.trim();
  if (!trimmed) {
    return { ok: false, error: "Please enter a valid date and time (IST)." };
  }

  const iso = parseIstDateTimeInputToIso(trimmed);
  if (!iso) {
    return { ok: false, error: "Please enter a valid date and time (IST)." };
  }

  if (new Date(iso).getTime() > now.getTime()) {
    return { ok: false, error: "Date and time cannot be in the future." };
  }

  return { ok: true, iso };
}

/**
 * Resolves the activity_date ISO string to send on save.
 * If the user did not touch the input, sends the exact time of saving.
 */
export function resolveActivityDateForSave(
  inputValue: string,
  dirty: boolean,
  now: Date = new Date(),
): ActivityDateValidationResult {
  if (!dirty) {
    return { ok: true, iso: now.toISOString() };
  }
  return validateActivityDateTimeInput(inputValue, now);
}

/**
 * Formats an activity ISO timestamp for display in Asia/Kolkata.
 * Returns "—" for null/undefined/invalid values.
 */
export function formatActivityDateTimeIst(
  value: string | Date | null | undefined,
): string {
  if (value == null || value === "") return "—";

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  try {
    return IST_DISPLAY_FORMATTER.format(date);
  } catch {
    return "—";
  }
}
