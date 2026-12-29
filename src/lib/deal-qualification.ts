export const DEAL_CURRENCIES = [
  "INR",
  "USD",
  "EUR",
  "GBP",
  "JPY",
  "CAD",
  "AUD",
] as const;

export interface QualificationValues {
  budgetAmount: string | number | null | undefined;
  currency: string | null | undefined;
  budgetUnknown: boolean | null | undefined;
  ownerId: number | null | undefined;
  decisionMakerId: number | null | undefined;
  timeline: string | null | undefined;
  requirement: string | null | undefined;
}

export interface QualificationCheck {
  key: "budget" | "owner" | "decision_maker" | "timeline" | "requirement";
  label: string;
  filled: boolean;
}

export interface QualificationEvaluation {
  checks: QualificationCheck[];
  filledCount: number;
  totalCount: number;
  progressPercent: number;
  missingLabels: string[];
}

export function formatOwnerName(
  firstName?: string | null,
  lastName?: string | null,
  email?: string | null,
  fallback = "",
): string {
  const name = [firstName, lastName].filter(Boolean).join(" ").trim();
  return name || email || fallback;
}

export function toDateInputValue(value?: string | null): string {
  if (!value) return "";
  return value.slice(0, 10);
}

export function formatQualificationDate(dateString?: string | null): string {
  if (!dateString) return "Not set";
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return "Not set";
  return parsed.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function evaluateQualification(
  values: QualificationValues,
): QualificationEvaluation {
  const rawBudget =
    values.budgetAmount == null ? "" : String(values.budgetAmount).trim();
  const parsedBudget = Number(rawBudget);
  const budgetFilled =
    Boolean(values.budgetUnknown) ||
    (rawBudget !== "" &&
      Number.isFinite(parsedBudget) &&
      parsedBudget >= 0 &&
      Boolean(values.currency));

  const checks: QualificationCheck[] = [
    { key: "budget", label: "Budget", filled: budgetFilled },
    { key: "owner", label: "Deal owner", filled: values.ownerId != null },
    {
      key: "decision_maker",
      label: "Decision maker",
      filled: values.decisionMakerId != null,
    },
    {
      key: "timeline",
      label: "Timeline",
      filled: Boolean(values.timeline && values.timeline.trim() !== ""),
    },
    {
      key: "requirement",
      label: "Requirement",
      filled: Boolean(values.requirement && values.requirement.trim() !== ""),
    },
  ];

  const filledCount = checks.filter((c) => c.filled).length;
  const totalCount = checks.length;
  const progressPercent = Math.round((filledCount / totalCount) * 100);
  const missingLabels = checks.filter((c) => !c.filled).map((c) => c.label);

  return {
    checks,
    filledCount,
    totalCount,
    progressPercent,
    missingLabels,
  };
}
