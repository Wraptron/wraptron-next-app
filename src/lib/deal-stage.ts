export const LOST_REASON_MIN = 3;
export const LOST_REASON_MAX = 500;

const LOST_STAGES = new Set(["lost", "closed-lost", "closed_lost"]);

/** Normalize stage names for comparison (e.g. "Closed - Lost" → "closed-lost"). */
export function normalizeDealStage(stage: string): string {
  return stage
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function isLostDealStage(stage: string | null | undefined): boolean {
  if (!stage) return false;
  return LOST_STAGES.has(normalizeDealStage(stage));
}

export function isLostDealState(
  stage: string | null | undefined,
  status: string | null | undefined,
): boolean {
  return isLostDealStage(stage) || status?.trim().toLowerCase() === "lost";
}

export interface LostReasonValidationResult {
  valid: boolean;
  trimmed: string;
  error?: string;
}

export function validateLostReason(reason: string): LostReasonValidationResult {
  const trimmed = reason.trim();
  if (trimmed.length === 0) {
    return {
      valid: false,
      trimmed,
      error: "Reason for losing this deal cannot be empty or only spaces.",
    };
  }
  if (trimmed.length < LOST_REASON_MIN) {
    return {
      valid: false,
      trimmed,
      error: `Reason must be at least ${LOST_REASON_MIN} characters.`,
    };
  }
  if (trimmed.length > LOST_REASON_MAX) {
    return {
      valid: false,
      trimmed,
      error: `Reason must be at most ${LOST_REASON_MAX} characters.`,
    };
  }
  return { valid: true, trimmed };
}
