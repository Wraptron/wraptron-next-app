"use client";

import React from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";

export interface CreateTaskSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  idPrefix: string;
  relatedToLabel: string;
  taskName: string;
  onTaskNameChange: (value: string) => void;
  dueDate: string;
  onDueDateChange: (value: string) => void;
  description: string;
  onDescriptionChange: (value: string) => void;
  completed: boolean;
  onCompletedChange: (value: boolean) => void;
  saving: boolean;
  error: string | null;
  onSave: () => void;
  onCancel: () => void;
}

export function CreateTaskSheet({
  open,
  onOpenChange,
  idPrefix,
  relatedToLabel,
  taskName,
  onTaskNameChange,
  dueDate,
  onDueDateChange,
  description,
  onDescriptionChange,
  completed,
  onCompletedChange,
  saving,
  error,
  onSave,
  onCancel,
}: CreateTaskSheetProps) {
  const nameId = `${idPrefix}-task-name`;
  const dueId = `${idPrefix}-task-due`;
  const relatedId = `${idPrefix}-task-related`;
  const descId = `${idPrefix}-task-desc`;
  const completedId = `${idPrefix}-task-completed`;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-lg"
      >
        <SheetHeader className="border-b border-border px-6 py-4">
          <SheetTitle className="text-lg">Create Task</SheetTitle>
        </SheetHeader>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
        >
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <h3 className="text-sm font-semibold text-foreground">
              Task Information
            </h3>

            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[120px_1fr] sm:gap-4">
              <Label
                htmlFor={nameId}
                className="text-sm text-muted-foreground sm:text-right"
              >
                Task Name
              </Label>
              <Input
                id={nameId}
                value={taskName}
                onChange={(e) => onTaskNameChange(e.target.value)}
                placeholder="e.g. Send proposal"
                autoFocus
              />
            </div>

            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[120px_1fr] sm:gap-4">
              <Label
                htmlFor={dueId}
                className="text-sm text-muted-foreground sm:text-right"
              >
                Due Date
              </Label>
              <Input
                id={dueId}
                type="datetime-local"
                value={dueDate}
                onChange={(e) => onDueDateChange(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[120px_1fr] sm:gap-4">
              <Label
                htmlFor={relatedId}
                className="text-sm text-muted-foreground sm:text-right"
              >
                Related To
              </Label>
              <Input
                id={relatedId}
                value={relatedToLabel}
                readOnly
                disabled
                className="text-foreground disabled:opacity-90"
              />
            </div>

            <div className="grid grid-cols-1 items-start gap-2 sm:grid-cols-[120px_1fr] sm:gap-4">
              <Label
                htmlFor={descId}
                className="text-sm text-muted-foreground sm:pt-2 sm:text-right"
              >
                Description
              </Label>
              <Textarea
                id={descId}
                rows={4}
                value={description}
                onChange={(e) => onDescriptionChange(e.target.value)}
                placeholder="A few words about this task"
              />
            </div>

            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[120px_1fr] sm:gap-4">
              <span className="hidden sm:block" aria-hidden="true" />
              <div className="flex items-center gap-2">
                <Checkbox
                  id={completedId}
                  checked={completed}
                  onCheckedChange={(checked) =>
                    onCompletedChange(checked === true)
                  }
                />
                <Label
                  htmlFor={completedId}
                  className="cursor-pointer text-sm font-normal"
                >
                  Mark as completed
                </Label>
              </div>
            </div>

            {error ? (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}
          </div>

          <SheetFooter className="flex-row justify-end gap-2 border-t border-border px-6 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
