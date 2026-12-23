"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { usePageTitle } from "@/contexts/page-title-context";
import { usePermission } from "@/hooks/use-permission";
import { ApiError, billsApi, type Bill, type BillAttachment } from "@/lib/api";
import { BillPreview } from "@/components/bill-preview";
import { BillHistory } from "@/components/bill-history";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  CloudUpload,
  Download,
  Loader2,
  Paperclip,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";

const VOID_REASON_MIN = 3;
const VOID_REASON_MAX = 500;
const MAX_ATTACHMENTS = 3;
const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;
const ATTACHMENT_TYPES = ["application/pdf", "image/jpeg", "image/png"];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatWhen(value: string): string {
  const date = new Date(value.includes("T") ? value : value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export default function BillDetailPage() {
  const params = useParams();
  const router = useRouter();
  const can = usePermission();
  const { setTitle } = usePageTitle();
  const [bill, setBill] = useState<Bill | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [openIssues, setOpenIssues] = useState<string[]>([]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [opening, setOpening] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [voiding, setVoiding] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);

  const id = typeof params.id === "string" ? parseInt(params.id, 10) : NaN;

  const reload = async () => {
    const fresh = await billsApi.getById(id);
    setBill(fresh);
    setHistoryKey((k) => k + 1);
  };

  useEffect(() => {
    if (Number.isNaN(id)) {
      setError("Invalid bill ID");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    billsApi
      .getById(id)
      .then(setBill)
      .catch(() => setError("Failed to load bill"))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    setTitle(bill ? `Bill ${bill.bill_number}` : null);
    return () => setTitle(null);
  }, [bill, setTitle]);

  const handleDelete = async () => {
    if (!bill) return;
    setDeleting(true);
    try {
      await billsApi.delete(bill.id);
      router.push("/accounts/bills");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to delete bill");
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const handleOpen = async () => {
    if (!bill) return;
    setOpening(true);
    setActionError(null);
    setOpenIssues([]);
    try {
      const updated = await billsApi.open(bill.id);
      setBill(updated);
      setHistoryKey((k) => k + 1);
    } catch (e) {
      const fields = e instanceof ApiError
        ? (e.data as { fields?: Record<string, string> } | undefined)?.fields
        : undefined;
      setActionError(e instanceof Error ? e.message : "Failed to open bill");
      setOpenIssues(fields ? Object.values(fields) : []);
    } finally {
      setOpening(false);
    }
  };

  const trimmedReason = voidReason.trim();
  const reasonValid = trimmedReason.length >= VOID_REASON_MIN && trimmedReason.length <= VOID_REASON_MAX;

  const handleVoid = async () => {
    if (!bill || !reasonValid || voiding) return;
    setVoiding(true);
    setVoidError(null);
    try {
      const updated = await billsApi.void(bill.id, trimmedReason);
      setBill(updated);
      setVoidOpen(false);
      setVoidReason("");
      setActionError(null);
      setHistoryKey((k) => k + 1);
    } catch (e) {
      setVoidError(e instanceof Error ? e.message : "Failed to void bill");
    } finally {
      setVoiding(false);
    }
  };

  const handlePushToZoho = async () => {
    if (!bill) return;
    setSyncing(true);
    setActionError(null);
    try {
      const result = await billsApi.pushToZoho(bill.id);
      setBill(result);
      if (!result.zoho_sync?.synced && result.zoho_sync?.error) setActionError(result.zoho_sync.error);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to sync bill to Zoho Books");
    } finally {
      setSyncing(false);
    }
  };

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!bill || !file) return;
    setActionError(null);
    if (!ATTACHMENT_TYPES.includes(file.type)) {
      setActionError("Only PDF, JPEG and PNG files can be attached.");
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setActionError(`${file.name} is ${formatBytes(file.size)}; files can be at most 2 MB.`);
      return;
    }
    setUploading(true);
    try {
      await billsApi.addAttachment(bill.id, {
        file_name: file.name,
        content_type: file.type,
        data_base64: await fileToBase64(file),
      });
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to attach the file");
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (attachment: BillAttachment) => {
    if (!bill) return;
    try {
      const blob = await billsApi.downloadAttachment(bill.id, attachment.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = attachment.file_name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to download the file");
    }
  };

  const handleRemoveAttachment = async (attachment: BillAttachment) => {
    if (!bill) return;
    setActionError(null);
    try {
      await billsApi.deleteAttachment(bill.id, attachment.id);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to remove the file");
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !bill) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Card className="max-w-md">
          <CardContent className="pt-6">
            <p className="mb-4 text-destructive">{error || "Bill not found"}</p>
            <Link href="/accounts/bills">
              <Button variant="outline">Back to bills</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const lockState = bill.lock_state ?? (bill.tax_calc_version == null ? "legacy" : "draft");
  const isLegacy = lockState === "legacy";
  const attachments = bill.attachments ?? [];
  const canEdit = can("bills.update") && lockState === "draft";
  const canOpen = can("bills.update") && lockState === "draft";
  const canDelete = can("bills.delete") && (lockState === "draft" || isLegacy);
  const canVoid = can("bills.void") && lockState === "open";
  const canSync = isLegacy && can("bills.update") && !bill.zoho_bill_id;
  const canAttach = (can("bills.create") || can("bills.update")) &&
    (lockState === "draft" || lockState === "open") &&
    attachments.length < MAX_ATTACHMENTS;
  const canRemoveAttachment = can("bills.update") && lockState === "draft";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-4xl px-4 py-8">
        <div className="mb-6">
          <Link href="/accounts/bills">
            <Button variant="ghost" className="mb-4">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to bills
            </Button>
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold">{bill.bill_number}</h1>
                {lockState === "draft" && <Badge variant="outline">Draft</Badge>}
                {lockState === "open" && <Badge>Open</Badge>}
                {lockState === "void" && (
                  <span className="rounded border border-destructive/40 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-destructive">
                    Void
                  </span>
                )}
                {isLegacy && (bill.zoho_bill_id
                  ? (
                    <Badge className="bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
                      Synced to Zoho
                    </Badge>
                  )
                  : <Badge variant="outline">Not synced to Zoho</Badge>)}
              </div>
              <p className="mt-1 text-muted-foreground">{bill.vendor_name}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {canEdit && (
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/accounts/bills/${bill.id}/edit`}>
                    <Pencil className="mr-2 h-4 w-4" />
                    Edit
                  </Link>
                </Button>
              )}
              {canOpen && (
                <Button size="sm" onClick={handleOpen} disabled={opening}>
                  {opening
                    ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    : <CheckCircle2 className="mr-2 h-4 w-4" />}
                  Open bill
                </Button>
              )}
              {canSync && (
                <Button variant="outline" size="sm" onClick={handlePushToZoho} disabled={syncing}>
                  {syncing
                    ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    : <CloudUpload className="mr-2 h-4 w-4" />}
                  Sync to Zoho
                </Button>
              )}
              {canVoid && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => {
                    setVoidError(null);
                    setVoidOpen(true);
                  }}
                >
                  <Ban className="mr-2 h-4 w-4" />
                  Void
                </Button>
              )}
              {canDelete && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete
                </Button>
              )}
            </div>
          </div>
        </div>

        {actionError && (
          <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <p>{actionError}</p>
            {openIssues.length > 0 && (
              <ul className="mt-1 list-disc pl-5">
                {openIssues.map((issue) => <li key={issue}>{issue}</li>)}
              </ul>
            )}
          </div>
        )}

        {lockState === "void" && (
          <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
            <p className="font-medium text-destructive">This bill is void and no longer counts as an expense.</p>
            {bill.void_reason && <p className="mt-1">Reason: {bill.void_reason}</p>}
            {bill.voided_at && <p className="mt-1 text-muted-foreground">Voided on {formatWhen(bill.voided_at)}</p>}
          </div>
        )}
        {lockState === "open" && (
          <p className="mb-4 text-sm text-muted-foreground">
            This bill is open and can no longer be edited or deleted.
            {can("bills.void") ? " Void it to cancel it." : " An owner can void it."}
          </p>
        )}
        {lockState === "draft" && (
          <p className="mb-4 text-sm text-muted-foreground">
            Draft bills don&apos;t count as expenses until they are opened.
          </p>
        )}
        {isLegacy && (
          <p className="mb-4 text-sm text-muted-foreground">
            This bill was imported from Zoho Books or created before the vendor master, so it can&apos;t be edited here.
          </p>
        )}

        <Card>
          <CardContent className="pt-6">
            <BillPreview bill={bill} />
          </CardContent>
        </Card>

        {!isLegacy && (
          <Card className="mt-6">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Paperclip className="h-4 w-4" />
                Files ({attachments.length}/{MAX_ATTACHMENTS})
              </CardTitle>
              {canAttach && (
                <>
                  <input
                    ref={fileInput}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    className="hidden"
                    onChange={handleUpload}
                  />
                  <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()} disabled={uploading}>
                    {uploading
                      ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      : <Upload className="mr-2 h-4 w-4" />}
                    Attach file
                  </Button>
                </>
              )}
            </CardHeader>
            <CardContent>
              {attachments.length === 0
                ? <p className="text-sm text-muted-foreground">No files. Attach the vendor&apos;s bill (PDF, JPEG or PNG, up to 2 MB).</p>
                : (
                  <ul className="divide-y">
                    {attachments.map((attachment) => (
                      <li key={attachment.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{attachment.file_name}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatBytes(attachment.byte_size)} · {formatWhen(attachment.created_at)}
                            {attachment.uploaded_by_name ? ` · ${attachment.uploaded_by_name}` : ""}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Download ${attachment.file_name}`}
                            onClick={() => handleDownload(attachment)}
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                          {canRemoveAttachment && (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Remove ${attachment.file_name}`}
                              onClick={() => handleRemoveAttachment(attachment)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
            </CardContent>
          </Card>
        )}

        <div className="mt-6">
          <BillHistory billId={bill.id} refreshKey={historyKey} />
        </div>
      </div>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {isLegacy ? "bill" : "draft"}</DialogTitle>
            <DialogDescription>
              {isLegacy
                ? `Remove ${bill.bill_number} from Wraptron? If it came from Zoho Books it stays there.`
                : `Delete the draft ${bill.bill_number}? This cannot be undone.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={voidOpen} onOpenChange={(open) => !voiding && setVoidOpen(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Void {bill.bill_number}</DialogTitle>
            <DialogDescription>
              The bill keeps its number and amounts but no longer counts as an expense, and the vendor bill
              number can be entered again. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="void-reason">Reason</Label>
            <Textarea
              id="void-reason"
              rows={3}
              maxLength={VOID_REASON_MAX}
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Why is this bill being voided?"
            />
            <p className="text-xs text-muted-foreground">
              {VOID_REASON_MIN}–{VOID_REASON_MAX} characters ({trimmedReason.length})
            </p>
            {voidError && <p className="text-sm text-destructive">{voidError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVoidOpen(false)} disabled={voiding}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleVoid} disabled={voiding || !reasonValid}>
              {voiding ? "Voiding…" : "Void bill"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
