"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Download, Loader2, Save } from "lucide-react";
import {
  ApiError,
  getApiErrorMessage,
  requirementsApi,
  type RequirementConflictPayload,
  type RequirementDoc,
} from "@/lib/api";
import {
  RequirementsAutosaveQueue,
  type RequirementDocSnapshot,
  type RequirementsSaveStatus,
} from "@/lib/requirements-autosave";
import {
  isMarkdownWithinLimit,
  utf8ByteLength,
  REQUIREMENT_MARKDOWN_MAX_BYTES,
} from "@/lib/requirements-limits";
import {
  canExportRequirementsPdf,
  downloadRequirementsPdf,
  requirementsPdfDocumentTitle,
} from "@/lib/requirements-print";
import { useOrganization } from "@/contexts/organization-context";
import { buildNavAccess, hasPermission } from "@/lib/nav-access";
import { RequirementsDocument } from "./requirements-document";
import { SaveStatus } from "./save-status";
import { ConflictDialog } from "./conflict-dialog";

type RequirementsTabProps = {
  projectId: number;
  projectName: string;
};

function toSnapshot(doc: RequirementDoc): RequirementDocSnapshot {
  return {
    markdown: doc.markdown ?? "",
    version: doc.version,
    updated_at: doc.updated_at,
    updated_by: doc.updated_by,
  };
}

function isConflictPayload(
  data: unknown,
): data is RequirementConflictPayload {
  if (!data || typeof data !== "object") return false;
  const d = data as RequirementConflictPayload;
  return !!d.current && typeof d.current.version === "number";
}

export function RequirementsTab({
  projectId,
  projectName,
}: RequirementsTabProps) {
  const { permissions, isOwner, isSuperAdmin } = useOrganization();
  const navAccess = buildNavAccess({
    permissions,
    isOwner: isOwner || isSuperAdmin,
  });
  const canEdit =
    navAccess.isOwner || hasPermission(navAccess.permissions, "projects.update");

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [markdown, setMarkdown] = useState("");
  const [documentKey, setDocumentKey] = useState(0);
  const [status, setStatus] = useState<RequirementsSaveStatus>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [sizeError, setSizeError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [conflictOpen, setConflictOpen] = useState(false);
  const [conflictCurrent, setConflictCurrent] =
    useState<RequirementDocSnapshot | null>(null);
  const [localConflictDraft, setLocalConflictDraft] = useState("");
  const [saveBusy, setSaveBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const queueRef = useRef<RequirementsAutosaveQueue | null>(null);
  const loadGenRef = useRef(0);

  const saveFn = useCallback(
    async (body: string, baseVersion: number) => {
      try {
        const doc = await requirementsApi.update(projectId, {
          markdown: body,
          base_version: baseVersion,
        });
        return toSnapshot(doc);
      } catch (err) {
        if (
          err instanceof ApiError &&
          err.status === 409 &&
          isConflictPayload(err.data)
        ) {
          throw {
            kind: "conflict" as const,
            current: toSnapshot(err.data.current),
          };
        }
        throw err;
      }
    },
    [projectId],
  );

  const loadDoc = useCallback(async () => {
    const gen = ++loadGenRef.current;
    setLoading(true);
    setLoadError(null);
    try {
      const doc = await requirementsApi.get(projectId);
      if (gen !== loadGenRef.current) return;

      queueRef.current?.dispose();
      queueRef.current = null;

      const snapshot = toSnapshot(doc);
      setMarkdown(snapshot.markdown);
      setDocumentKey((k) => k + 1);
      setStatus("saved");
      setSaveError(null);
      setSizeError(null);
      setConflictOpen(false);
      setConflictCurrent(null);

      if (canEdit) {
        queueRef.current = new RequirementsAutosaveQueue(
          snapshot,
          saveFn,
          {
            onStatus: setStatus,
            onSaved: () => {
              setSaveError(null);
            },
            onConflict: (current, localMarkdown) => {
              setConflictCurrent(current);
              setLocalConflictDraft(localMarkdown);
              setConflictOpen(true);
            },
            onError: (message) => setSaveError(message),
          },
          2000,
        );
      }
    } catch (err) {
      if (gen !== loadGenRef.current) return;
      setLoadError(getApiErrorMessage(err, "Failed to load requirements"));
    } finally {
      if (gen === loadGenRef.current) setLoading(false);
    }
  }, [projectId, canEdit, saveFn]);

  useEffect(() => {
    void loadDoc();
    return () => {
      loadGenRef.current += 1;
      const queue = queueRef.current;
      queueRef.current = null;
      if (queue) {
        void queue.flush().finally(() => queue.dispose());
      }
    };
  }, [loadDoc]);

  useEffect(() => {
    if (!canEdit) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (queueRef.current?.hasUnsavedChanges()) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [canEdit]);

  useEffect(() => {
    if (!canEdit) return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        void queueRef.current?.flush();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () =>
      document.removeEventListener("visibilitychange", onVisibility);
  }, [canEdit]);

  const onMarkdownChange = (next: string) => {
    setMarkdown(next);
    setNotice(null);
    if (!isMarkdownWithinLimit(next)) {
      setSizeError(
        `Document is ${utf8ByteLength(next).toLocaleString()} bytes; limit is ${REQUIREMENT_MARKDOWN_MAX_BYTES.toLocaleString()} bytes (200 KB). Autosave paused until under the limit.`,
      );
      setStatus("error");
      return;
    }
    setSizeError(null);
    queueRef.current?.setDraft(next);
  };

  const adoptServerDoc = (snapshot: RequirementDocSnapshot) => {
    setMarkdown(snapshot.markdown);
    setDocumentKey((k) => k + 1);
    queueRef.current?.adoptServerDoc(snapshot, true);
    setConflictOpen(false);
    setConflictCurrent(null);
  };

  const handleLoadTheirs = () => {
    if (!conflictCurrent || !queueRef.current) return;
    adoptServerDoc(conflictCurrent);
    setNotice(null);
  };

  const handleKeepMine = async () => {
    if (!conflictCurrent || !queueRef.current) return;
    try {
      await navigator.clipboard.writeText(localConflictDraft || markdown);
      setNotice("Your draft was copied to the clipboard.");
    } catch {
      setNotice(
        "Could not copy to clipboard. Your draft is still available until you load theirs.",
      );
    }
    adoptServerDoc(conflictCurrent);
  };

  const handleConflictCancel = () => {
    setConflictOpen(false);
    setStatus("conflict");
    setNotice(
      "Autosave paused due to a conflict. Retry to overwrite with your draft (uses their version as base), or reload.",
    );
  };

  const handleConflictRetry = () => {
    if (!conflictCurrent || !queueRef.current) {
      setConflictOpen(true);
      return;
    }
    const ok = window.confirm(
      "Retry saving your draft? This overwrites the server copy using their latest version number as the base.",
    );
    if (!ok) return;
    const draft = localConflictDraft || markdown;
    setMarkdown(draft);
    setDocumentKey((k) => k + 1);
    queueRef.current.resumeAfterConflictWithLocalDraft(conflictCurrent.version);
    queueRef.current.setDraft(draft);
    void queueRef.current.flush();
    setNotice(null);
  };

  const handleSave = useCallback(async () => {
    if (!canEdit || !queueRef.current) return;
    if (sizeError) {
      setNotice(sizeError);
      return;
    }
    if (
      status === "saving" ||
      status === "saved" ||
      status === "conflict" ||
      saveBusy
    ) {
      return;
    }
    if (!queueRef.current.hasUnsavedChanges()) return;

    setSaveBusy(true);
    setNotice(null);
    try {
      const ok = await queueRef.current.flush();
      if (ok) setNotice("Saved");
    } finally {
      setSaveBusy(false);
    }
  }, [canEdit, sizeError, status, saveBusy]);

  useEffect(() => {
    if (!canEdit) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      void handleSave();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canEdit, handleSave]);

  const handleDownloadPdf = useCallback(async () => {
    if (!canExportRequirementsPdf(markdown) || pdfBusy) return;
    setExportError(null);
    setNotice(null);
    setPdfBusy(true);
    try {
      if (canEdit) {
        if (sizeError) {
          setExportError(sizeError);
          return;
        }
        if (status === "conflict") {
          setConflictOpen(true);
          return;
        }
        const ok = await queueRef.current?.flush();
        if (ok === false) {
          if (queueRef.current?.hasUnsavedChanges()) {
            return;
          }
        }
      }

      const result = await downloadRequirementsPdf({
        markdown,
        projectName,
        documentTitle: requirementsPdfDocumentTitle(projectName),
      });

      if (!result.ok) {
        setExportError(result.message);
      }
    } catch (err) {
      setExportError(
        getApiErrorMessage(err, "Failed to prepare the PDF export."),
      );
    } finally {
      setPdfBusy(false);
    }
  }, [canEdit, markdown, pdfBusy, projectName, sizeError, status]);

  if (loading) {
    return (
      <Card>
        <CardContent className="pt-6 space-y-3">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-[320px] w-full" />
        </CardContent>
      </Card>
    );
  }

  if (loadError) {
    return (
      <Card>
        <CardContent className="pt-6 space-y-3">
          <p className="text-red-600">{loadError}</p>
          <Button type="button" variant="outline" onClick={() => void loadDoc()}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const saveStatusNode = canEdit ? (
    <SaveStatus
      status={status}
      errorMessage={sizeError || saveError}
      onRetry={() => {
        if (sizeError) return;
        if (status === "conflict") {
          handleConflictRetry();
          return;
        }
        void queueRef.current?.retry();
      }}
    />
  ) : (
    <p className="text-sm text-muted-foreground">View only</p>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          {saveStatusNode}
          {notice && (
            <p className="text-sm text-muted-foreground" role="status">
              {notice}
            </p>
          )}
          {sizeError && (
            <p className="text-sm text-red-600" role="alert">
              {sizeError}
            </p>
          )}
          {exportError && (
            <p className="text-sm text-red-600" role="alert">
              {exportError}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Save"
              title="Save (Ctrl+S)"
              disabled={
                saveBusy ||
                status === "saving" ||
                status === "saved" ||
                status === "conflict" ||
                !!sizeError
              }
              onClick={() => void handleSave()}
            >
              {saveBusy || status === "saving" ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save
            </Button>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Download PDF"
                  disabled={pdfBusy || !canExportRequirementsPdf(markdown)}
                  onClick={() => void handleDownloadPdf()}
                >
                  {pdfBusy ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4 mr-2" />
                  )}
                  Download PDF
                </Button>
              </span>
            </TooltipTrigger>
            {!canExportRequirementsPdf(markdown) ? (
              <TooltipContent>Nothing to export</TooltipContent>
            ) : null}
          </Tooltip>
        </div>
      </div>

      <RequirementsDocument
        projectName={projectName}
        documentKey={documentKey}
        initialMarkdown={markdown}
        editable={canEdit}
        onChange={onMarkdownChange}
      />

      <ConflictDialog
        open={conflictOpen}
        current={conflictCurrent}
        onLoadTheirs={handleLoadTheirs}
        onKeepMine={() => void handleKeepMine()}
        onCancel={handleConflictCancel}
      />
    </div>
  );
}
