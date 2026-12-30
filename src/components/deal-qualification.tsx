"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { DealQualificationSheet } from "@/components/deal-qualification-sheet";
import { DealScopeBadges } from "@/components/deal-scope-badges";
import { LostReasonDialog } from "@/components/lost-reason-dialog";
import { WonScopeDialog } from "@/components/won-scope-dialog";
import { QualificationProgressBar } from "@/components/qualification-progress-bar";
import { useAuth } from "@/contexts/auth-context";
import { useCurrency } from "@/contexts/currency-context";
import { useDealOwners } from "@/hooks/use-deal-owners";
import { useDealScopeOptions } from "@/hooks/use-deal-scope-options";
import { usePermission } from "@/hooks/use-permission";
import { useSalesStages } from "@/hooks/use-sales-stages";
import { dealsApi, getApiErrorMessage, type Deal } from "@/lib/api";
import {
  evaluateQualification,
  formatOwnerName,
  formatQualificationDate,
} from "@/lib/deal-qualification";
import {
  formatWonProjectMessage,
  getLostStageName,
  getNextDealStage,
  isClosedDealState,
  needsScopeForWonTransition,
} from "@/lib/deal-stage";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardEdit,
  Loader2,
  Lock,
  XCircle,
} from "lucide-react";

export interface DealQualificationProps {
  deal: Deal;
  onRefresh: (updatedDeal?: Deal) => void;
}

export function DealQualification({ deal, onRefresh }: DealQualificationProps) {
  const { user: currentUser } = useAuth();
  const { formatCurrency } = useCurrency();
  const can = usePermission();
  const canEdit = can("sales.update");
  const { stageNames } = useSalesStages(true);

  const needsOwnerLookup = deal.owner_id != null && !deal.owner_name?.trim();
  const { ownerMap } = useDealOwners(needsOwnerLookup);
  const { error: scopeOptionsError, labelFor: scopeLabelFor } =
    useDealScopeOptions(true);

  const [formOpen, setFormOpen] = useState(false);
  const [movingNext, setMovingNext] = useState(false);
  const [lostDialogOpen, setLostDialogOpen] = useState(false);
  const [lostDialogError, setLostDialogError] = useState<string | null>(null);
  const [markingLost, setMarkingLost] = useState(false);
  const [wonDialogOpen, setWonDialogOpen] = useState(false);
  const [wonDialogError, setWonDialogError] = useState<string | null>(null);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const ownerDisplay = useMemo(() => {
    if (deal.owner_name?.trim()) return deal.owner_name.trim();
    if (deal.owner_id == null) return "Not set";
    if (ownerMap[deal.owner_id]) return ownerMap[deal.owner_id];
    if (currentUser && Number(currentUser.id) === Number(deal.owner_id)) {
      const me = formatOwnerName(
        currentUser.first_name,
        currentUser.last_name,
        currentUser.email,
      );
      if (me) return me;
    }
    return "Assigned team member";
  }, [deal.owner_id, deal.owner_name, ownerMap, currentUser]);

  const isClosed = isClosedDealState(deal.stage, deal.status);
  const nextStage = useMemo(
    () => getNextDealStage(stageNames, deal.stage),
    [stageNames, deal.stage],
  );
  const lostStageName = useMemo(
    () => getLostStageName(stageNames),
    [stageNames],
  );

  const evaluation = useMemo(
    () =>
      evaluateQualification({
        budgetAmount: deal.value,
        currency: deal.currency,
        budgetUnknown: deal.budget_unknown,
        ownerId: deal.owner_id,
        decisionMakerId: deal.decision_maker_id,
        timeline: deal.timeline,
        requirement: deal.requirement,
      }),
    [deal],
  );

  const budgetDisplay = deal.budget_unknown
    ? "Not known yet"
    : deal.value != null
      ? formatCurrency(Number(deal.value), deal.currency)
      : "Not set";

  const handleMoveToNextStep = async () => {
    if (!canEdit || isClosed || busy) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    if (evaluation.missingLabels.length > 0) {
      setMissingFields(evaluation.missingLabels);
      return;
    }

    if (!nextStage) {
      setErrorMessage(
        "This deal is already at the last stage in Settings order.",
      );
      return;
    }

    if (
      needsScopeForWonTransition({
        previousStage: deal.stage,
        previousStatus: deal.status,
        nextStage,
        scopeOfWork: deal.scope_of_work,
        projectId: deal.project_id,
      })
    ) {
      setWonDialogError(null);
      setWonDialogOpen(true);
      return;
    }

    setMissingFields([]);
    setMovingNext(true);
    try {
      const updated = await dealsApi.update(deal.id, { stage: nextStage });
      setSuccessMessage(
        updated.project
          ? formatWonProjectMessage(updated.project)
          : `Deal moved to "${nextStage}".`,
      );
      onRefresh(updated);
    } catch (err) {
      setErrorMessage(
        getApiErrorMessage(err, "Failed to move deal to the next step."),
      );
    } finally {
      setMovingNext(false);
    }
  };

  const handleConfirmWon = async (selectedScope: string[]) => {
    if (!canEdit || isClosed || !nextStage || busy) return;
    setWonDialogError(null);
    setMovingNext(true);
    try {
      const updated = await dealsApi.update(deal.id, {
        stage: nextStage,
        scope_of_work: selectedScope,
      });
      setWonDialogOpen(false);
      setSuccessMessage(
        updated.project
          ? formatWonProjectMessage(updated.project)
          : `Deal moved to "${nextStage}".`,
      );
      onRefresh(updated);
    } catch (err) {
      setWonDialogError(
        getApiErrorMessage(err, "Failed to mark deal as won."),
      );
    } finally {
      setMovingNext(false);
    }
  };

  const handleConfirmLost = async (trimmedReason: string) => {
    if (!canEdit || isClosed) return;
    setLostDialogError(null);
    setMarkingLost(true);
    try {
      const updated = await dealsApi.update(deal.id, {
        stage: lostStageName,
        lost_reason: trimmedReason,
      });
      setLostDialogOpen(false);
      setSuccessMessage(`Deal moved to "${lostStageName}".`);
      onRefresh(updated);
    } catch (err) {
      setLostDialogError(
        getApiErrorMessage(err, "Failed to mark deal as Closed - Lost."),
      );
    } finally {
      setMarkingLost(false);
    }
  };

  const busy = movingNext || markingLost;

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <CardTitle>Qualification</CardTitle>
            <span
              className="text-sm font-medium text-muted-foreground tabular-nums"
              aria-live="polite"
            >
              {evaluation.filledCount} of {evaluation.totalCount} filled
            </span>
          </div>
          {canEdit && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setMissingFields([]);
                setErrorMessage(null);
                setSuccessMessage(null);
                setFormOpen(true);
              }}
            >
              <ClipboardEdit className="mr-2 h-4 w-4" />
              {evaluation.filledCount === 0
                ? "Fill qualification"
                : "Edit qualification"}
            </Button>
          )}
        </div>
        <QualificationProgressBar
          filledCount={evaluation.filledCount}
          totalCount={evaluation.totalCount}
          progressPercent={evaluation.progressPercent}
        />
      </CardHeader>

      <CardContent className="space-y-5">
        {!canEdit && (
          <Alert>
            <Lock className="h-4 w-4" />
            <AlertTitle>Read-only access</AlertTitle>
            <AlertDescription>
              You can view this deal&apos;s qualification details, but you do
              not have permission to edit deals.
            </AlertDescription>
          </Alert>
        )}

        {missingFields.length > 0 && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Complete missing fields before moving forward</AlertTitle>
            <AlertDescription>
              Missing: {missingFields.join(", ")}.
            </AlertDescription>
          </Alert>
        )}

        {errorMessage && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        )}

        {successMessage && (
          <Alert>
            <CheckCircle2 className="h-4 w-4" />
            <AlertDescription>{successMessage}</AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <p className="text-sm font-medium text-muted-foreground">Budget</p>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {budgetDisplay}
            </p>
          </div>
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              Deal owner
            </p>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {ownerDisplay}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              Decision maker
            </p>
            {deal.decision_maker_id && deal.decision_maker_name ? (
              <Link
                href={`/contacts/${deal.decision_maker_id}`}
                className="mt-1 inline-block text-sm font-semibold text-primary hover:underline"
              >
                {deal.decision_maker_name}
              </Link>
            ) : (
              <p className="mt-1 text-sm font-semibold text-foreground">
                {deal.decision_maker_name || "Not set"}
              </p>
            )}
          </div>
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              Timeline (needed by)
            </p>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {formatQualificationDate(deal.timeline)}
            </p>
          </div>
        </div>

        <div className="rounded-md border border-border bg-muted/50 p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Requirement
          </p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-foreground">
            {deal.requirement?.trim() || "No requirement added yet."}
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">
            Scope of work
          </p>
          <DealScopeBadges
            values={deal.scope_of_work}
            labelFor={scopeLabelFor}
            emptyLabel="No scope of work selected yet."
          />
          {scopeOptionsError && (
            <p className="text-xs text-muted-foreground">
              Scope labels could not be loaded ({scopeOptionsError}).
            </p>
          )}
        </div>

        {canEdit && !isClosed && (
          <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => {
                setLostDialogError(null);
                setLostDialogOpen(true);
              }}
              disabled={busy}
            >
              <XCircle className="mr-2 h-4 w-4" />
              Move to Closed - Lost
            </Button>
            <Button
              type="button"
              onClick={() => void handleMoveToNextStep()}
              disabled={busy}
            >
              {movingNext ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="mr-2 h-4 w-4" />
              )}
              Move to next step
            </Button>
          </div>
        )}
      </CardContent>

      <DealQualificationSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        deal={deal}
        onSaved={(message, updatedDeal) => {
          setMissingFields([]);
          setErrorMessage(null);
          if (message) setSuccessMessage(message);
          onRefresh(updatedDeal);
        }}
      />

      <LostReasonDialog
        open={lostDialogOpen}
        dealTitle={deal.title}
        submitting={markingLost}
        error={lostDialogError}
        onCancel={() => {
          setLostDialogOpen(false);
          setLostDialogError(null);
        }}
        onConfirm={(trimmedReason) => void handleConfirmLost(trimmedReason)}
      />

      <WonScopeDialog
        open={wonDialogOpen}
        dealTitle={deal.title}
        submitting={movingNext}
        error={wonDialogError}
        onCancel={() => {
          setWonDialogOpen(false);
          setWonDialogError(null);
        }}
        onConfirm={(selectedScope) => void handleConfirmWon(selectedScope)}
      />
    </Card>
  );
}
