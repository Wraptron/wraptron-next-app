"use client";

import type { Invoice, InvoiceSettings } from "@/lib/api";
import {
  GST_TAX_CALC_VERSION,
  supplyTypeFor,
  taxSummaryRows,
  type TaxSummaryRow,
} from "@/lib/gst-tax";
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

/**
 * Tax rows for the summary. Version-1 invoices show stored amounts per tax
 * and rate; legacy invoices keep the plain CGST/SGST rows.
 */
function invoiceTaxRows(invoice: Invoice): { rows: TaxSummaryRow[]; pending: boolean } {
  if (Number(invoice.tax_calc_version) !== GST_TAX_CALC_VERSION) {
    return {
      rows: [
        { label: "CGST", amount: Number(invoice.cgst_total || 0) },
        { label: "SGST", amount: Number(invoice.sgst_total || 0) },
      ],
      pending: false,
    };
  }
  const supplyType = supplyTypeFor(invoice.seller_state_code, invoice.place_of_supply_code);
  if (invoice.igst_total == null || !supplyType) return { rows: [], pending: true };
  const rows = taxSummaryRows(
    supplyType,
    (invoice.items ?? []).map((item) => ({
      gst_rate: item.gst_rate,
      cgst: item.cgst_amount,
      sgst: item.sgst_amount,
      igst: item.igst_amount,
    })),
  );
  return { rows: rows.length > 0 ? rows : [{ label: "GST", amount: 0 }], pending: false };
}

export function InvoicePreview({
  invoice,
  settings,
}: {
  invoice: Invoice;
  settings?: InvoiceSettings | null;
}) {
  const tax = invoiceTaxRows(invoice);
  return (
    <div className="space-y-4 text-sm">
      <div className="flex justify-between gap-4">
        <div>
          <div className="text-base font-semibold">
            {settings?.company_name || "Company"}
          </div>
          <div className="whitespace-pre-line text-muted-foreground">
            {settings?.company_address || "—"}
          </div>
          <div>GSTIN: {settings?.company_gst || "—"}</div>
          {settings?.company_logo_url && (
            <img
              src={settings.company_logo_url}
              alt="Company logo"
              className="mt-2 h-10 object-contain"
            />
          )}
        </div>
        <div className="text-right">
          <div className="text-lg font-semibold">TAX INVOICE</div>
          {String(invoice.status ?? "").toLowerCase() === "void" && (
            <div className="my-1 inline-block rounded border-2 border-destructive px-2 text-base font-bold uppercase tracking-widest text-destructive">
              Void
            </div>
          )}
          <div>#{invoice.invoice_number}</div>
          <div>Date: {formatDate(invoice.invoice_date)}</div>
          <div>Due: {formatDate(invoice.due_date)}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <div className="font-semibold">Bill to</div>
          <div>{invoice.customer_name}</div>
          <div className="whitespace-pre-line text-muted-foreground">
            {invoice.customer_address || "—"}
          </div>
          <div>GSTIN: {invoice.customer_gst || "—"}</div>
        </div>
        <div className="space-y-1 text-muted-foreground">
          <div>Payment terms: {invoice.payment_terms || "—"}</div>
          <div>Place of supply: {invoice.place_of_supply || "—"}</div>
        </div>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead>HSN</TableHead>
              <TableHead>Qty</TableHead>
              <TableHead>Rate</TableHead>
              <TableHead>Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoice.items?.map((item, idx) => (
              <TableRow key={item.id ?? idx}>
                <TableCell>{item.item_description}</TableCell>
                <TableCell>{item.hsn}</TableCell>
                <TableCell>{item.quantity}</TableCell>
                <TableCell>{money(Number(item.rate || 0))}</TableCell>
                <TableCell>{money(Number(item.amount || 0))}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="ml-auto max-w-xs space-y-1 rounded-md border bg-muted/40 p-3">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>{money(Number(invoice.subtotal || 0))}</span>
        </div>
        {tax.rows.map((row) => (
          <div key={row.label} className="flex justify-between">
            <span>{row.label}</span>
            <span>{money(row.amount)}</span>
          </div>
        ))}
        {invoice.round_off != null && Number(invoice.round_off) !== 0 && (
          <div className="flex justify-between">
            <span>Round Off</span>
            <span>{money(Number(invoice.round_off))}</span>
          </div>
        )}
        {tax.pending && (
          <div className="text-xs text-amber-700 dark:text-amber-300">
            Tax pending: set the seller state and place of supply, then save the invoice.
          </div>
        )}
        <div className="flex justify-between font-semibold">
          <span>Total</span>
          <span>{money(Number(invoice.total || 0))}</span>
        </div>
      </div>

      <div>
        <div className="font-semibold">Terms and conditions</div>
        <div className="whitespace-pre-line text-muted-foreground">
          {invoice.terms_and_conditions || "—"}
        </div>
      </div>
      <div>
        <div className="font-semibold">Authorized signature</div>
        <div className="text-muted-foreground">
          {invoice.authorized_signature || "—"}
        </div>
      </div>
    </div>
  );
}
