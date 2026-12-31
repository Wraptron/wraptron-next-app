"use client";

import React from "react";
import { openSans } from "@/fonts/open-sans";
import type { Invoice, InvoiceSettings } from "@/lib/api";
import {
  GST_TAX_CALC_VERSION,
  supplyTypeFor,
  taxSummaryRows,
  type TaxSummaryRow,
} from "@/lib/gst-tax";

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-");
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

function numberToWordsIndian(num: number): string {
  if (!Number.isFinite(num) || num === 0) return "Indian Rupee Zero Only";
  const abs = Math.abs(num);
  const rupees = Math.floor(abs);
  const paise = Math.round((abs - rupees) * 100);

  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen",
  ];
  const tens = [
    "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety",
  ];

  function convertTwoDigits(n: number): string {
    if (n < 20) return ones[n];
    const t = Math.floor(n / 10);
    const r = n % 10;
    return tens[t] + (r > 0 ? " " + ones[r] : "");
  }

  function convertThreeDigits(n: number): string {
    const h = Math.floor(n / 100);
    const r = n % 100;
    let res = "";
    if (h > 0) res += ones[h] + " Hundred";
    if (r > 0) res += (res ? " " : "") + convertTwoDigits(r);
    return res;
  }

  function convertRupees(n: number): string {
    if (n === 0) return "";
    let res = "";
    const crore = Math.floor(n / 10000000);
    n %= 10000000;
    const lakh = Math.floor(n / 100000);
    n %= 100000;
    const thousand = Math.floor(n / 1000);
    n %= 1000;
    const hundred = n;

    if (crore > 0) res += convertRupees(crore) + " Crore ";
    if (lakh > 0) res += convertTwoDigits(lakh) + " Lakh ";
    if (thousand > 0) res += convertTwoDigits(thousand) + " Thousand ";
    if (hundred > 0) res += convertThreeDigits(hundred) + " ";
    return res.trim();
  }

  const words = convertRupees(rupees);
  let result = words ? `Indian Rupee ${words}` : "Indian Rupee Zero";
  if (paise > 0) {
    result += ` and ${convertTwoDigits(paise)} Paise`;
  }
  return result + " Only";
}

/**
 * Tax rows for the summary. Version-1 invoices show stored amounts per tax
 * and rate; legacy invoices keep the plain CGST/SGST rows.
 */
function invoiceTaxRows(invoice: Invoice): {
  rows: TaxSummaryRow[];
  pending: boolean;
  columnLabel: string;
} {
  if (Number(invoice.tax_calc_version) !== GST_TAX_CALC_VERSION) {
    const placeOfSupply = invoice.place_of_supply || "";
    const isInterstate =
      Boolean(placeOfSupply) &&
      !placeOfSupply.includes("Tamil Nadu") &&
      !placeOfSupply.includes("33");
    return {
      rows: [
        { label: "CGST", amount: Number(invoice.cgst_total || 0) },
        { label: "SGST", amount: Number(invoice.sgst_total || 0) },
      ],
      pending: false,
      columnLabel: isInterstate ? "IGST" : "CGST/SGST",
    };
  }
  const supplyType = supplyTypeFor(
    invoice.seller_state_code,
    invoice.place_of_supply_code,
  );
  if (invoice.igst_total == null || !supplyType) {
    return { rows: [], pending: true, columnLabel: "GST" };
  }
  const rows = taxSummaryRows(
    supplyType,
    (invoice.items ?? []).map((item) => ({
      gst_rate: item.gst_rate,
      cgst: item.cgst_amount,
      sgst: item.sgst_amount,
      igst: item.igst_amount,
    })),
  );
  return {
    rows: rows.length > 0 ? rows : [{ label: "GST", amount: 0 }],
    pending: false,
    columnLabel: supplyType === "intra_state" ? "CGST/SGST" : "IGST",
  };
}

export function InvoicePreview({
  invoice,
  settings,
}: {
  invoice: Invoice;
  settings?: InvoiceSettings | null;
}) {
  const items = invoice.items || [];
  const tax = invoiceTaxRows(invoice);
  const subtotal = Number(invoice.subtotal || 0);
  const total = Number(invoice.total || 0);
  const balanceDue =
    invoice.balance_due != null ? Number(invoice.balance_due) : total;
  const roundOff = invoice.round_off != null ? Number(invoice.round_off) : 0;

  const rawNumber = invoice.invoice_number?.trim() || "";
  const formattedDocumentNumber = !rawNumber
    ? "Draft"
    : rawNumber.startsWith("#")
      ? rawNumber
      : `# ${rawNumber}`;

  const placeOfSupply = invoice.place_of_supply || "Tamil Nadu (33)";
  const isVoid = String(invoice.status ?? "").toLowerCase() === "void";

  return (
    <div
      className={`${openSans.className} mx-auto max-w-[820px] print:max-w-none`}
    >
      <article className="flex min-h-[1123px] flex-col border border-neutral-200/80 bg-white px-12 py-10 text-[12px] leading-relaxed text-neutral-900 shadow-md print:min-h-[100vh] print:border-none print:shadow-none">
        <div className="flex-1">
          {/* Header */}
          <header className="flex items-start justify-between gap-8">
            {/* Left: Logo & Company Letterhead */}
            <div className="flex flex-col items-start">
              <img
                src={settings?.company_logo_url || "/wraptron-logo-full.jpg"}
                alt={settings?.company_name || "Wraptron"}
                className="h-5 w-auto object-contain"
              />
              <div className="mt-2 text-xs font-bold text-neutral-900">
                {settings?.company_name || "Wraptron Apptech LLP"}
              </div>
              <div className="mt-0.5 space-y-0.5 text-[11px] text-neutral-800">
                {settings?.company_address ? (
                  <div className="whitespace-pre-line">
                    {settings.company_address}
                  </div>
                ) : (
                  <>
                    <div>12B, Sreedharan street, Ayavoo colony</div>
                    <div>Chennai, Tamil Nadu, India</div>
                    <div>600029</div>
                  </>
                )}
                <div>GSTIN: {settings?.company_gst || "33AAEFW1781C1ZF"}</div>
                <div>PHONE: 9094779005</div>
              </div>
            </div>

            {/* Right: Title & Meta */}
            <div className="min-w-[240px] text-right">
              <h1 className="text-3xl font-normal tracking-normal text-neutral-900">
                TAX INVOICE
              </h1>
              {isVoid && (
                <div className="mt-2 inline-block rounded border-2 border-destructive px-2 py-0.5 text-sm font-bold uppercase tracking-widest text-destructive">
                  Void
                </div>
              )}
              <div className="mt-2 text-sm font-bold text-neutral-900">
                {formattedDocumentNumber}
              </div>

              <div className="mt-4 space-y-1.5 text-xs">
                <div className="flex justify-end gap-6">
                  <span className="text-neutral-500">Invoice Date :</span>
                  <span className="min-w-[80px] text-right font-medium text-neutral-900">
                    {formatDate(invoice.invoice_date)}
                  </span>
                </div>
                <div className="flex justify-end gap-6">
                  <span className="text-neutral-500">Terms :</span>
                  <span className="min-w-[80px] text-right font-medium text-neutral-900">
                    {invoice.payment_terms || "Net 30"}
                  </span>
                </div>
                <div className="flex justify-end gap-6">
                  <span className="text-neutral-500">Due Date :</span>
                  <span className="min-w-[80px] text-right font-medium text-neutral-900">
                    {formatDate(invoice.due_date)}
                  </span>
                </div>
              </div>
            </div>
          </header>

          {/* Bill To */}
          <section className="mt-6">
            <div className="text-[11px] font-normal text-neutral-500">
              Bill To
            </div>
            <div className="mt-0.5 text-xs font-bold uppercase text-neutral-900">
              {invoice.customer_name}
            </div>
            {invoice.customer_address ? (
              <div className="mt-0.5 whitespace-pre-line text-[11px] text-neutral-800">
                {invoice.customer_address}
              </div>
            ) : null}
            {invoice.customer_gst ? (
              <div className="mt-0.5 text-[11px] text-neutral-800">
                GSTIN {invoice.customer_gst}
              </div>
            ) : null}
            <div className="mt-0.5 text-[11px] text-neutral-800">
              Place Of Supply: {placeOfSupply}
            </div>
          </section>

          {/* Items Table */}
          <div className="mt-5">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-[#2e2e2e] text-left text-[11px] font-medium text-white">
                  <th className="px-2 py-2 font-semibold">#</th>
                  <th className="px-2 py-2 font-semibold">
                    Item &amp; Description
                  </th>
                  <th className="px-2 py-2 text-center font-semibold">
                    HSN/SAC
                  </th>
                  <th className="px-2 py-2 text-right font-semibold">Qty</th>
                  <th className="px-2 py-2 text-right font-semibold">Rate</th>
                  <th className="px-2 py-2 text-right font-semibold">
                    {tax.columnLabel}
                  </th>
                  <th className="px-2 py-2 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => {
                  const detailLines = (item.item_description || "—")
                    .split("\n")
                    .map((l) => l.trim())
                    .filter(Boolean);
                  const title = detailLines[0] || "—";
                  const bullets = detailLines.slice(1);
                  const qty = Number(item.quantity || 1);
                  const rate = Number(item.rate || 0);
                  const amount = Number(item.amount ?? rate * qty);
                  const taxPercent = Number(item.gst_rate || 0);
                  const hasStoredTax =
                    Number(invoice.tax_calc_version) === GST_TAX_CALC_VERSION &&
                    invoice.igst_total != null;
                  const taxAmount = hasStoredTax
                    ? Number(item.cgst_amount || 0) +
                      Number(item.sgst_amount || 0) +
                      Number(item.igst_amount || 0)
                    : (amount * taxPercent) / 100;

                  return (
                    <tr
                      key={item.id ?? index}
                      className="border-b border-neutral-200 align-top"
                    >
                      <td className="px-2 py-2 text-neutral-900">
                        {index + 1}
                      </td>
                      <td className="px-2 py-2">
                        <div className="font-bold text-neutral-900">{title}</div>
                        {bullets.length > 0 ? (
                          <div className="mt-0.5 space-y-0.5 text-[11px] text-neutral-600">
                            {bullets.map((b, bIdx) => (
                              <div key={bIdx}>{b}</div>
                            ))}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-2 py-2 text-center text-neutral-800">
                        {item.hsn || "—"}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums text-neutral-900">
                        {qty % 1 === 0 ? qty : qty.toFixed(2)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums text-neutral-900">
                        {money(rate)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        <div className="text-neutral-900">
                          {money(taxAmount)}
                        </div>
                        {taxPercent > 0 ? (
                          <div className="text-[10px] text-neutral-500">
                            {taxPercent}%
                          </div>
                        ) : null}
                      </td>
                      <td className="px-2 py-2 text-right font-normal tabular-nums text-neutral-900">
                        {money(amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Totals & Total In Words */}
          <div className="mt-5 flex flex-col items-start justify-between gap-6 md:flex-row">
            {/* Total In Words */}
            <div className="max-w-[320px] text-xs">
              <div className="text-neutral-500">Total In Words:</div>
              <div className="mt-1 font-bold italic leading-normal text-neutral-900">
                {numberToWordsIndian(total)}
              </div>
            </div>

            {/* Totals Summary */}
            <div className="w-full max-w-[280px] space-y-2 text-xs">
              <div className="flex justify-between text-neutral-800">
                <span>Sub Total</span>
                <span className="tabular-nums">{money(subtotal)}</span>
              </div>

              {tax.rows.map((row) => (
                <div
                  key={row.label}
                  className="flex justify-between text-neutral-800"
                >
                  <span>{row.label}</span>
                  <span className="tabular-nums">{money(row.amount)}</span>
                </div>
              ))}

              {roundOff !== 0 ? (
                <div className="flex justify-between text-neutral-800">
                  <span>Round Off</span>
                  <span className="tabular-nums">{money(roundOff)}</span>
                </div>
              ) : null}

              {tax.pending && (
                <div className="text-xs text-amber-700">
                  Tax pending: set the seller state and place of supply, then
                  save the invoice.
                </div>
              )}

              <div className="flex justify-between pt-1 text-sm font-bold text-neutral-900">
                <span>Total</span>
                <span className="tabular-nums">{money(total)}</span>
              </div>

              {/* Balance Due bar */}
              <div className="flex items-center justify-between bg-[#f4f4f5] px-3 py-2 text-xs font-bold text-neutral-900">
                <span>Balance Due</span>
                <span className="tabular-nums">{money(balanceDue)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Terms pinned to bottom of A4 page */}
        <div className="mt-auto border-t border-neutral-300 pt-4">
          <h2 className="text-sm font-bold text-neutral-900">
            Terms &amp; Conditions
          </h2>

          <div className="mt-3 text-xs font-semibold text-neutral-800">
            Payment Details
          </div>
          <div className="mt-1 space-y-0.5 text-xs text-neutral-700">
            <div>Company Name: Wraptron Apptech LLP</div>
            <div>Account Number: 101 0052 7904</div>
            <div>IFSC: IDFB 0080 127</div>
            <div>Swift Code: IDFB IN BB MUM</div>
            <div>Branch: THIRUVANMIYUR BRANCH</div>
            <div>UPI: wraptron@axl</div>
          </div>

          {invoice.terms_and_conditions ? (
            <div className="mt-3 whitespace-pre-line text-xs text-neutral-600">
              {invoice.terms_and_conditions}
            </div>
          ) : null}

          <div className="mt-8">
            <div className="flex items-center gap-4 text-xs text-neutral-900">
              <span>Authorized Signature</span>
              <div className="w-44 border-b border-neutral-800" />
            </div>
            <div className="mt-1 pl-[135px] text-xs text-neutral-600">
              {invoice.authorized_signature || "Brahma Rishi"}
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
