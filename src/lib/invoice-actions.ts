import type { Invoice } from "./api";

export type InvoiceLockState = "zoho" | "draft" | "sent" | "void";

/**
 * How an invoice may be changed. Zoho imports keep their own rules; sent
 * Wraptron invoices are read-only and can only be voided. No status is a draft.
 */
export function invoiceLockState(
  invoice: Pick<Invoice, "imported_from_zoho" | "status">,
): InvoiceLockState {
  if (invoice.imported_from_zoho === true) return "zoho";
  const status = String(invoice.status ?? "").trim().toLowerCase();
  if (!status || status === "draft") return "draft";
  if (status === "void") return "void";
  return "sent";
}

export const VOID_REASON_MIN = 3;
export const VOID_REASON_MAX = 500;

export function isValidVoidReason(reason: string): boolean {
  const trimmed = reason.trim();
  return trimmed.length >= VOID_REASON_MIN && trimmed.length <= VOID_REASON_MAX;
}

export function invoiceDisplayNumber(
  invoice: Pick<Invoice, "invoice_number"> | null | undefined,
): string {
  const num = invoice?.invoice_number?.trim();
  return num ? num : "Draft";
}

export function invoiceStatusKey(invoice: Pick<Invoice, "status">): string | null {
  const status = invoice.status?.trim().toLowerCase();
  return status || null;
}

export interface InvoicePermissionFlags {
  canRead?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
  canVoid?: boolean;
  canReadPayments?: boolean;
  canCreatePayments?: boolean;
}

export interface InvoiceActionState {
  lockState: InvoiceLockState;
  editable: boolean;
  canView: boolean;
  canEdit: boolean;
  canIssue: boolean;
  canSend: boolean;
  canPrintPdfShare: boolean;
  sendLabel: string;
  canDelete: boolean;
  canVoid: boolean;
  hasLivePayments: boolean;
  voidDisabled: boolean;
  voidDisabledReason: string | null;
  editDisabledReason: string | null;
  deleteDisabledReason: string | null;
  canViewPayments: boolean;
  canRecordPayment: boolean;
}

export function canViewInvoicePayments(
  invoice: Pick<Invoice, "imported_from_zoho" | "status">,
  canReadPayments: boolean,
): boolean {
  if (!canReadPayments) return false;
  const lockState = invoiceLockState(invoice);
  return lockState === "sent" || lockState === "void";
}

export function canRecordInvoicePayment(
  invoice: Pick<Invoice, "imported_from_zoho" | "status" | "balance_due">,
  canCreatePayments: boolean,
): boolean {
  if (!canCreatePayments) return false;
  if (invoiceLockState(invoice) !== "sent") return false;
  if (invoiceStatusKey(invoice) === "paid") return false;
  if (invoice.balance_due != null && Number(invoice.balance_due) <= 0) return false;
  return true;
}

/** Computes action visibility and disabled reasons matching backend invoice rules. */
export function getInvoiceActionState(
  invoice: Pick<
    Invoice,
    "imported_from_zoho" | "status" | "balance_due" | "has_live_payments" | "last_email_status"
  >,
  perms: InvoicePermissionFlags,
  options?: { hasLivePayments?: boolean },
): InvoiceActionState {
  const lockState = invoiceLockState(invoice);
  const editable = lockState === "draft" || lockState === "zoho";
  const hasLivePayments = Boolean(options?.hasLivePayments ?? invoice.has_live_payments);
  const canSendEmail = Boolean(perms.canUpdate) && (lockState === "sent" || lockState === "zoho");

  return {
    lockState,
    editable,
    canView: perms.canRead ?? true,
    canEdit: Boolean(perms.canUpdate) && editable,
    canIssue: Boolean(perms.canUpdate) && lockState === "draft",
    canSend: canSendEmail,
    canPrintPdfShare: lockState !== "draft",
    sendLabel: invoice.last_email_status ? "Resend invoice email" : "Send invoice email",
    canDelete: Boolean(perms.canDelete) && editable,
    canVoid: Boolean(perms.canVoid) && lockState === "sent",
    hasLivePayments,
    voidDisabled: hasLivePayments,
    voidDisabledReason: hasLivePayments ? "Void the payments on this invoice first" : null,
    editDisabledReason:
      lockState === "sent"
        ? "Sent invoices cannot be edited; void instead."
        : lockState === "void"
          ? "Void invoices cannot be edited."
          : null,
    deleteDisabledReason:
      lockState === "sent"
        ? "Sent invoices cannot be deleted; void instead."
        : lockState === "void"
          ? "Void invoices cannot be deleted."
          : null,
    canViewPayments: canViewInvoicePayments(invoice, Boolean(perms.canReadPayments)),
    canRecordPayment: canRecordInvoicePayment(invoice, Boolean(perms.canCreatePayments)),
  };
}
