"use client";

import {
  EXPENSE_ACCOUNT_OPTIONS,
  PAID_THROUGH_OPTIONS,
  type Bill,
} from "@/lib/api";
import { GST_TREATMENT_LABELS, stateLabel } from "@/lib/gst";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

function formatDate(value?: string) {
  if (!value) return "—";
  return value.slice(0, 10);
}

export function BillPreview({ bill }: { bill: Bill }) {
  const isLegacy = bill.tax_calc_version == null;
  const igstTotal = Number(bill.igst_total || 0);
  const showIgst = !isLegacy && igstTotal > 0;
  const showSplit = !showIgst;
  const roundOff = Number(bill.round_off || 0);
  const placeOfSupply = bill.place_of_supply_code
    ? stateLabel(bill.place_of_supply_code)
    : bill.place_of_supply;
  const expenseAccountLabel = bill.expense_account
    ? (EXPENSE_ACCOUNT_OPTIONS.find((o) => o.value === bill.expense_account)?.label ??
      bill.expense_account)
    : null;
  const paidThroughLabel = bill.paid_through
    ? (PAID_THROUGH_OPTIONS.find((o) => o.value === bill.paid_through)?.label ??
      bill.paid_through)
    : null;

  return (
    <div className="space-y-4 text-sm">
      <div className="flex justify-between gap-4">
        <div>
          <div className="text-lg font-semibold">EXPENSE BILL</div>
          <div className="font-mono">#{bill.bill_number}</div>
          {bill.vendor_bill_number ? <div>Vendor bill no.: {bill.vendor_bill_number}</div> : null}
          <div>Date: {formatDate(bill.bill_date)}</div>
          <div>Due: {formatDate(bill.due_date)}</div>
        </div>
        <div className="text-right text-muted-foreground">
          {bill.status ? (
            <div className="capitalize">{bill.status.replace(/_/g, " ")}</div>
          ) : null}
          {bill.balance_due != null ? (
            <div>Balance due: {money(Number(bill.balance_due))}</div>
          ) : null}
          {bill.reverse_charge ? <div className="font-medium text-foreground">Reverse charge applies</div> : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <div className="font-semibold">Vendor</div>
          <div>{bill.vendor_name}</div>
          <div className="whitespace-pre-line text-muted-foreground">
            {bill.vendor_address || "—"}
          </div>
          <div>GSTIN: {bill.vendor_gst || "—"}</div>
          {bill.gst_treatment ? <div>GST treatment: {GST_TREATMENT_LABELS[bill.gst_treatment]}</div> : null}
          {bill.vendor_state_code ? <div>State: {stateLabel(bill.vendor_state_code)}</div> : null}
        </div>
        <div className="space-y-1 text-muted-foreground">
          <div>Payment terms: {bill.payment_terms || "—"}</div>
          <div>Place of supply: {placeOfSupply || "—"}</div>
          {expenseAccountLabel ? <div>Expense account: {expenseAccountLabel}</div> : null}
          {bill.expense_type ? (
            <div className="capitalize">Expense type: {bill.expense_type}</div>
          ) : null}
          {paidThroughLabel ? <div>Paid through: {paidThroughLabel}</div> : null}
        </div>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead>HSN/SAC</TableHead>
              <TableHead>Qty</TableHead>
              <TableHead>Rate</TableHead>
              <TableHead>GST</TableHead>
              {!isLegacy && <TableHead>ITC</TableHead>}
              <TableHead className="text-right">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {bill.items?.map((item, idx) => (
              <TableRow key={item.id ?? idx}>
                <TableCell>{item.item_description}</TableCell>
                <TableCell>{item.hsn}</TableCell>
                <TableCell>{item.quantity}</TableCell>
                <TableCell>{money(Number(item.rate || 0))}</TableCell>
                <TableCell>{Number(item.gst_rate || 0)}%</TableCell>
                {!isLegacy && <TableCell>{item.itc_eligible ? "Yes" : "No"}</TableCell>}
                <TableCell className="text-right">{money(Number(item.amount || 0))}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="ml-auto max-w-xs space-y-1 rounded-md border bg-muted/40 p-3">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>{money(Number(bill.subtotal || 0))}</span>
        </div>
        {showSplit && (
          <>
            <div className="flex justify-between">
              <span>CGST</span>
              <span>{money(Number(bill.cgst_total || 0))}</span>
            </div>
            <div className="flex justify-between">
              <span>SGST</span>
              <span>{money(Number(bill.sgst_total || 0))}</span>
            </div>
          </>
        )}
        {showIgst && (
          <div className="flex justify-between">
            <span>IGST</span>
            <span>{money(igstTotal)}</span>
          </div>
        )}
        {roundOff !== 0 && (
          <div className="flex justify-between">
            <span>Round off</span>
            <span>{money(roundOff)}</span>
          </div>
        )}
        <div className="flex justify-between font-semibold">
          <span>Total</span>
          <span>{money(Number(bill.total || 0))}</span>
        </div>
        {!isLegacy && bill.igst_total == null && (
          <p className="pt-1 text-xs text-muted-foreground">Tax isn&apos;t calculated yet.</p>
        )}
      </div>
    </div>
  );
}
