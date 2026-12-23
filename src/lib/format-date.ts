const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const IST_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "numeric",
  day: "2-digit",
});

/**
 * Formats a project created timestamp as "09 Dec 2026" in Asia/Kolkata.
 * Returns "—" for null/undefined/invalid input.
 */
export function formatProjectDate(
  value: string | Date | null | undefined,
): string {
  if (value == null || value === "") return "—";

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  try {
    const parts = IST_FORMATTER.formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === type)?.value;

    const day = get("day");
    const monthNum = Number(get("month"));
    const year = get("year");

    if (!day || !year || !Number.isFinite(monthNum) || monthNum < 1 || monthNum > 12) {
      return "—";
    }

    return `${day} ${MONTHS[monthNum - 1]} ${year}`;
  } catch {
    return "—";
  }
}
