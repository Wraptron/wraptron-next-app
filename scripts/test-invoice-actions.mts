import assert from "node:assert/strict";
import test from "node:test";
import {
  canRecordInvoicePayment,
  canViewInvoicePayments,
  getInvoiceActionState,
  invoiceDisplayNumber,
  isValidVoidReason,
} from "../src/lib/invoice-actions.ts";

const ALL_PERMS = {
  canRead: true,
  canUpdate: true,
  canDelete: true,
  canVoid: true,
  canReadPayments: true,
  canCreatePayments: true,
};

const STAFF_PERMS = {
  canRead: true,
  canUpdate: true,
  canDelete: true,
  canVoid: false,
  canReadPayments: true,
  canCreatePayments: true,
};

const READ_ONLY_PERMS = {
  canRead: true,
  canUpdate: false,
  canDelete: false,
  canVoid: false,
  canReadPayments: true,
  canCreatePayments: false,
};

test("converted draft invoice allows edit, issue, delete; blocks email, pdf, void, and payment links", () => {
  const convertedDraft = {
    id: 42,
    quote_id: 7,
    invoice_number: null,
    status: "draft",
    imported_from_zoho: false,
    balance_due: null,
  };
  const owner = getInvoiceActionState(convertedDraft, ALL_PERMS);
  assert.equal(owner.lockState, "draft");
  assert.equal(owner.canView, true);
  assert.equal(owner.canEdit, true);
  assert.equal(owner.canIssue, true);
  assert.equal(owner.canSend, false);
  assert.equal(owner.canPrintPdfShare, false);
  assert.equal(owner.canDelete, true);
  assert.equal(owner.canVoid, false);
  assert.equal(owner.canViewPayments, false);
  assert.equal(owner.canRecordPayment, false);
  assert.equal(invoiceDisplayNumber(convertedDraft), "Draft");
  assert.equal(invoiceDisplayNumber({ invoice_number: "INV-000268" }), "INV-000268");

  const reader = getInvoiceActionState(convertedDraft, READ_ONLY_PERMS);
  assert.equal(reader.canView, true);
  assert.equal(reader.canEdit, false);
  assert.equal(reader.canIssue, false);
  assert.equal(reader.canSend, false);
  assert.equal(reader.canPrintPdfShare, false);
  assert.equal(reader.canDelete, false);
  assert.equal(reader.canVoid, false);
});

test("sent Wraptron invoice blocks edit and delete, keeps email/resend, pdf, and shows void only for invoices.void", () => {
  const sentInvoice = {
    status: "sent",
    imported_from_zoho: false,
    balance_due: null,
    has_live_payments: false,
    last_email_status: null,
  };
  const owner = getInvoiceActionState(sentInvoice, ALL_PERMS);
  assert.equal(owner.lockState, "sent");
  assert.equal(owner.canEdit, false);
  assert.equal(owner.canDelete, false);
  assert.equal(owner.canIssue, false);
  assert.equal(owner.canPrintPdfShare, true);
  assert.match(owner.editDisabledReason ?? "", /cannot be edited/i);
  assert.match(owner.deleteDisabledReason ?? "", /cannot be deleted/i);
  assert.equal(owner.canSend, true);
  assert.equal(owner.sendLabel, "Send invoice email");
  assert.equal(owner.canVoid, true);
  assert.equal(owner.voidDisabled, false);
  assert.equal(owner.canViewPayments, true);
  assert.equal(owner.canRecordPayment, true);

  const emailed = getInvoiceActionState({ ...sentInvoice, last_email_status: "sent" }, ALL_PERMS);
  assert.equal(emailed.sendLabel, "Resend invoice email");

  const staff = getInvoiceActionState(sentInvoice, STAFF_PERMS);
  assert.equal(staff.canEdit, false);
  assert.equal(staff.canDelete, false);
  assert.equal(staff.canSend, true);
  assert.equal(staff.canVoid, false);
  assert.equal(staff.canViewPayments, true);
  assert.equal(staff.canRecordPayment, true);
});

test("sent Wraptron invoice with live payments cannot be voided and stops allowing record payment once paid", () => {
  const partialInvoice = {
    status: "partially_paid",
    imported_from_zoho: false,
    balance_due: 500,
    has_live_payments: true,
  };
  const partialOwner = getInvoiceActionState(partialInvoice, ALL_PERMS);
  assert.equal(partialOwner.canVoid, true);
  assert.equal(partialOwner.voidDisabled, true);
  assert.equal(
    partialOwner.voidDisabledReason,
    "Void the payments on this invoice first",
  );
  assert.equal(partialOwner.canRecordPayment, true);

  const paidInvoice = {
    status: "paid",
    imported_from_zoho: false,
    balance_due: 0,
    has_live_payments: true,
  };
  const paidOwner = getInvoiceActionState(paidInvoice, ALL_PERMS);
  assert.equal(paidOwner.voidDisabled, true);
  assert.equal(paidOwner.canViewPayments, true);
  assert.equal(paidOwner.canRecordPayment, false);
});

test("void Wraptron invoice blocks edit, send, delete, void, and record payment while keeping payment history", () => {
  const voidInvoice = {
    status: "void",
    imported_from_zoho: false,
    balance_due: 0,
  };
  const owner = getInvoiceActionState(voidInvoice, ALL_PERMS);
  assert.equal(owner.lockState, "void");
  assert.equal(owner.canEdit, false);
  assert.equal(owner.canSend, false);
  assert.equal(owner.canDelete, false);
  assert.equal(owner.canVoid, false);
  assert.equal(owner.canRecordPayment, false);
  assert.equal(owner.canViewPayments, true);
});

test("Zoho-imported invoice stays editable, deletable, sendable, and never voidable or payable here", () => {
  for (const status of ["draft", "sent", "paid", "void"]) {
    const zohoInvoice = {
      status,
      imported_from_zoho: true,
      balance_due: 100,
    };
    const owner = getInvoiceActionState(zohoInvoice, ALL_PERMS);
    assert.equal(owner.lockState, "zoho");
    assert.equal(owner.canEdit, true);
    assert.equal(owner.canDelete, true);
    assert.equal(owner.canSend, true);
    assert.equal(owner.canVoid, false);
    assert.equal(owner.canViewPayments, false);
    assert.equal(owner.canRecordPayment, false);
  }
});

test("void reason length and payment helper edge cases", () => {
  assert.equal(isValidVoidReason("  ab  "), false);
  assert.equal(isValidVoidReason("  abc  "), true);
  assert.equal(isValidVoidReason("x".repeat(501)), false);
  assert.equal(
    canViewInvoicePayments({ imported_from_zoho: false, status: "sent" }, false),
    false,
  );
  assert.equal(
    canRecordInvoicePayment(
      { imported_from_zoho: false, status: "sent", balance_due: null },
      false,
    ),
    false,
  );
});
