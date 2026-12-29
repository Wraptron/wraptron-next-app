"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ContactPicker } from "@/components/contact-picker";
import { QualificationProgressBar } from "@/components/qualification-progress-bar";
import { useCurrency } from "@/contexts/currency-context";
import { useDealOwners } from "@/hooks/use-deal-owners";
import { useSalesStages } from "@/hooks/use-sales-stages";
import {
  contactsApi,
  dealsApi,
  getApiErrorMessage,
  type Contact,
  type Deal,
} from "@/lib/api";
import {
  DEAL_CURRENCIES,
  evaluateQualification,
  toDateInputValue,
} from "@/lib/deal-qualification";
import { getNextDealStage, isClosedDealState } from "@/lib/deal-stage";
import { AlertCircle, ArrowRight, Loader2, Save } from "lucide-react";

const NO_OWNER_VALUE = "__no_owner__";

interface QualificationFormState {
  budgetAmount: string;
  currency: string;
  budgetUnknown: boolean;
  ownerId: number | null;
  decisionMakerId: number | null;
  timeline: string;
  requirement: string;
}

function initialStateFromDeal(
  deal: Deal,
  defaultCurrency: string,
): QualificationFormState {
  return {
    budgetAmount: deal.value != null ? String(deal.value) : "",
    currency: deal.currency || defaultCurrency || "INR",
    budgetUnknown: Boolean(deal.budget_unknown),
    ownerId: deal.owner_id ?? null,
    decisionMakerId: deal.decision_maker_id ?? null,
    timeline: toDateInputValue(deal.timeline),
    requirement: deal.requirement ?? "",
  };
}

export interface DealQualificationSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deal: Deal;
  onSaved: (message?: string) => void;
}

export function DealQualificationSheet({
  open,
  onOpenChange,
  deal,
  onSaved,
}: DealQualificationSheetProps) {
  const { currency: defaultCurrency } = useCurrency();
  const { stageNames } = useSalesStages(open);
  const { owners } = useDealOwners(open);

  const [form, setForm] = useState<QualificationFormState>(() =>
    initialStateFromDeal(deal, defaultCurrency),
  );
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [saving, setSaving] = useState(false);
  const [movingNext, setMovingNext] = useState(false);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm(initialStateFromDeal(deal, defaultCurrency));
      setMissingFields([]);
      setErrorMessage(null);
    }
  }, [open, deal, defaultCurrency]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    contactsApi
      .getAll({ limit: 1000 })
      .then((res) => {
        if (!cancelled) setContacts(res.data ?? []);
      })
      .catch(() => {
        if (!cancelled) setContacts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const ownerOptions = useMemo(() => {
    if (form.ownerId != null && !owners.some((o) => o.id === form.ownerId)) {
      return [
        ...owners,
        {
          id: form.ownerId,
          label: deal.owner_name?.trim() || "Assigned team member",
        },
      ];
    }
    return owners;
  }, [owners, form.ownerId, deal.owner_name]);

  const isClosed = isClosedDealState(deal.stage, deal.status);
  const nextStage = useMemo(
    () => getNextDealStage(stageNames, deal.stage),
    [stageNames, deal.stage],
  );
  const evaluation = useMemo(() => evaluateQualification(form), [form]);

  const buildPayload = () => {
    const trimmedBudget = form.budgetAmount.trim();
    const parsedBudget = trimmedBudget !== "" ? Number(trimmedBudget) : null;
    if (
      !form.budgetUnknown &&
      parsedBudget !== null &&
      (!Number.isFinite(parsedBudget) || parsedBudget < 0)
    ) {
      throw new Error("Budget amount must be a valid non-negative number.");
    }

    return {
      value: form.budgetUnknown ? null : parsedBudget,
      currency: form.currency || defaultCurrency || "INR",
      budget_unknown: form.budgetUnknown,
      owner_id: form.ownerId,
      decision_maker_id: form.decisionMakerId,
      timeline: form.timeline.trim() || null,
      requirement: form.requirement.trim() || null,
    };
  };

  const clearMissing = (label: string) => {
    setMissingFields((prev) => prev.filter((item) => item !== label));
  };

  const handleSave = async () => {
    setErrorMessage(null);
    setSaving(true);
    try {
      const payload = buildPayload();
      await dealsApi.update(deal.id, payload);
      onOpenChange(false);
      onSaved("Qualification details saved.");
    } catch (err) {
      setErrorMessage(
        getApiErrorMessage(err, "Failed to save qualification details."),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndMoveNext = async () => {
    setErrorMessage(null);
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

    setMissingFields([]);
    setMovingNext(true);
    try {
      const payload = buildPayload();
      await dealsApi.update(deal.id, { ...payload, stage: nextStage });
      onOpenChange(false);
      onSaved(`Saved and moved deal to "${nextStage}".`);
    } catch (err) {
      setErrorMessage(
        getApiErrorMessage(err, "Failed to move deal to the next step."),
      );
    } finally {
      setMovingNext(false);
    }
  };

  const busy = saving || movingNext;

  return (
    <Sheet open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <SheetContent className="flex w-full flex-col sm:max-w-lg">
        <SheetHeader className="space-y-2 border-b border-border pb-4">
          <div className="flex items-center justify-between pr-6">
            <SheetTitle>Qualification Form</SheetTitle>
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              {evaluation.filledCount} of {evaluation.totalCount} filled
            </span>
          </div>
          <SheetDescription>
            Qualify this deal with budget, owner, decision maker, timeline, and
            requirement.
          </SheetDescription>
          <QualificationProgressBar
            size="sm"
            filledCount={evaluation.filledCount}
            totalCount={evaluation.totalCount}
            progressPercent={evaluation.progressPercent}
          />
        </SheetHeader>

        <div className="min-w-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-4 py-4">
          {missingFields.length > 0 && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Complete missing fields</AlertTitle>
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

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="qualification-sheet-budget-amount">Budget</Label>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="qualification-sheet-budget-unknown"
                  checked={form.budgetUnknown}
                  disabled={busy}
                  onCheckedChange={(checked) => {
                    const isUnknown = Boolean(checked);
                    setForm((prev) => ({
                      ...prev,
                      budgetUnknown: isUnknown,
                      budgetAmount: isUnknown ? "" : prev.budgetAmount,
                    }));
                    clearMissing("Budget");
                  }}
                />
                <Label
                  htmlFor="qualification-sheet-budget-unknown"
                  className="cursor-pointer text-sm font-normal text-muted-foreground"
                >
                  Not known yet
                </Label>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[120px_1fr]">
              <Select
                value={form.currency}
                onValueChange={(value) =>
                  setForm((prev) => ({ ...prev, currency: value }))
                }
                disabled={busy || form.budgetUnknown}
              >
                <SelectTrigger
                  id="qualification-sheet-budget-currency"
                  className="w-full"
                >
                  <SelectValue placeholder="Currency" />
                </SelectTrigger>
                <SelectContent>
                  {DEAL_CURRENCIES.map((code) => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                id="qualification-sheet-budget-amount"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                placeholder={
                  form.budgetUnknown ? "Not known yet" : "Enter budget amount"
                }
                value={form.budgetAmount}
                disabled={busy || form.budgetUnknown}
                onChange={(e) => {
                  setForm((prev) => ({
                    ...prev,
                    budgetAmount: e.target.value,
                  }));
                  clearMissing("Budget");
                }}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="qualification-sheet-owner">Deal owner</Label>
            <Select
              value={
                form.ownerId != null ? String(form.ownerId) : NO_OWNER_VALUE
              }
              onValueChange={(value) => {
                setForm((prev) => ({
                  ...prev,
                  ownerId: value === NO_OWNER_VALUE ? null : Number(value),
                }));
                clearMissing("Deal owner");
              }}
              disabled={busy}
            >
              <SelectTrigger id="qualification-sheet-owner" className="w-full">
                <SelectValue placeholder="Select team member" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_OWNER_VALUE}>Unassigned</SelectItem>
                {ownerOptions.map((owner) => (
                  <SelectItem key={owner.id} value={String(owner.id)}>
                    {owner.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="qualification-sheet-decision-maker">
              Decision maker
            </Label>
            <ContactPicker
              id="qualification-sheet-decision-maker"
              contacts={contacts}
              value={form.decisionMakerId}
              fallbackLabel={deal.decision_maker_name}
              placeholder="Select decision maker contact"
              disabled={busy}
              onChange={(contactId) => {
                setForm((prev) => ({ ...prev, decisionMakerId: contactId }));
                clearMissing("Decision maker");
              }}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="qualification-sheet-timeline">
              Timeline (needed by)
            </Label>
            <Input
              id="qualification-sheet-timeline"
              type="date"
              value={form.timeline}
              disabled={busy}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, timeline: e.target.value }));
                clearMissing("Timeline");
              }}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="qualification-sheet-requirement">Requirement</Label>
            <Textarea
              id="qualification-sheet-requirement"
              rows={4}
              placeholder="Short description of what the client needs..."
              value={form.requirement}
              disabled={busy}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, requirement: e.target.value }));
                clearMissing("Requirement");
              }}
            />
          </div>
        </div>

        <SheetFooter className="flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:justify-between">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Cancel
          </Button>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleSave()}
              disabled={busy}
            >
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Save
            </Button>
            {!isClosed && (
              <Button
                type="button"
                onClick={() => void handleSaveAndMoveNext()}
                disabled={busy}
              >
                {movingNext ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="mr-2 h-4 w-4" />
                )}
                Move to next step
              </Button>
            )}
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
