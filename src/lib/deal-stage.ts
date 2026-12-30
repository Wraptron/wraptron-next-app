export const LOST_REASON_MIN = 3;
export const LOST_REASON_MAX = 500;

const WON_STAGES = new Set([
  "won",
  "closed-won",
  "won-closed",
  "closed_won",
]);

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

export function isWonDealStage(stage: string | null | undefined): boolean {
  if (!stage) return false;
  return WON_STAGES.has(normalizeDealStage(stage));
}

export function isWonDealState(
  stage: string | null | undefined,
  status: string | null | undefined,
): boolean {
  return isWonDealStage(stage) || status?.trim().toLowerCase() === "won";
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

export function isClosedDealState(
  stage: string | null | undefined,
  status: string | null | undefined,
): boolean {
  return isWonDealState(stage, status) || isLostDealState(stage, status);
}

/** Returns the next non-lost stage in Settings order, or null if at the end. */
export function getNextDealStage(
  stageNames: string[],
  currentStage: string | null | undefined,
): string | null {
  const forwardStages = stageNames.filter((name) => !isLostDealStage(name));
  const target = (currentStage || "").trim().toLowerCase();
  const idx = forwardStages.findIndex(
    (stage) => stage.trim().toLowerCase() === target,
  );
  if (idx === -1) return forwardStages[0] ?? null;
  return forwardStages[idx + 1] ?? null;
}

/** Returns the configured lost stage name from Settings, or a default fallback. */
export function getLostStageName(stageNames: string[]): string {
  return stageNames.find((stage) => isLostDealStage(stage)) || "Closed - Lost";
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

export interface WonTransitionCheckInput {
  previousStage?: string | null;
  previousStatus?: string | null;
  nextStage?: string | null;
  nextStatus?: string | null;
  scopeOfWork?: readonly string[] | null;
  projectId?: number | null;
}

/**
 * Returns true when a deal is transitioning from non-won to won, has no
 * linked project yet, and has no scope of work selected.
 */
export function needsScopeForWonTransition(
  input: WonTransitionCheckInput,
): boolean {
  const wasWon = isWonDealState(input.previousStage, input.previousStatus);
  const willBeWon = isWonDealState(input.nextStage, input.nextStatus);
  if (!willBeWon || wasWon) return false;
  if (input.projectId != null) return false;

  const hasScope =
    Array.isArray(input.scopeOfWork) &&
    input.scopeOfWork.some(
      (item) => typeof item === "string" && item.trim().length > 0,
    );
  return !hasScope;
}

export function formatWonProjectMessage(project: {
  project_name: string;
  status: string;
  created: boolean;
}): string {
  const label = project.project_name?.trim() || "Project";
  const statusPart = project.status?.trim() ? ` (${project.status.trim()})` : "";
  if (project.created) {
    return `Created project "${label}"${statusPart}.`;
  }
  return `Linked to existing project "${label}"${statusPart}.`;
}
