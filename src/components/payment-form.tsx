"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ApiError,
  companiesApi,
  invoicesApi,
  PAYMENT_METHODS,
  paymentsApi,
  type Company,
  type CreatePaymentInput,
  type OpenInvoice,
  type OpenInvoicesResponse,
  type Payment,
  type PaymentMethod,
} from "@/lib/api";
import {
  formatMoney,
  inputToPaise,
  moneyToPaise,
  paiseToInput,
  todayInIndia,
} from "@/lib/payment-format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2 } from "lucide-react";

function companyLabel(company: Company): string {
  return company.company_name || company.name || "Company";
}

type Customer = { kind: "company"; companyId: number } | { kind: "name"; name: string } | null;

interface RowState {
  amount: string;
  confirm: boolean;
}

function fieldErrorsOf(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  const fields = (error.data as { fields?: unknown } | undefined)?.fields;
  return fields && typeof fields === "object" ? (fields as Record<string, string>) : {};
}

export function PaymentForm({
  invoiceId,
  onSaved,
}: {
  /** Preselects this invoice's customer and applies the payment to it. */
  invoiceId?: number;
  onSaved: (payment: Payment) => void;
}) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [customer, setCustomer] = useState<Customer>(null);
  const [typedName, setTypedName] = useState("");
  const [useName, setUseName] = useState(false);
  const [open, setOpen] = useState<OpenInvoicesResponse | null>(null);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [rows, setRows] = useState<Record<number, RowState>>({});
  const [paymentDate, setPaymentDate] = useState(todayInIndia());
  const [method, setMethod] = useState<PaymentMethod>("bank_transfer");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [amount, setAmount] = useState("");
  const [tdsDeducted, setTdsDeducted] = useState(false);
  const [tdsAmount, setTdsAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [preselectInvoice, setPreselectInvoice] = useState<number | null>(invoiceId ?? null);
  /** Reused while the payload is unchanged, so a retried submit cannot record twice. */
  const attempt = useRef<{ payload: string; key: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const list = await companiesApi.getAll({ limit: 1000 }).catch(() => ({ data: [] as Company[] }));
      if (cancelled) return;
      setCompanies(list.data);
      if (!invoiceId) return;
      const invoice = await invoicesApi.getById(invoiceId).catch(() => null);
      if (cancelled || !invoice) return;
      if (invoice.company_id != null) {
        setCustomer({ kind: "company", companyId: Number(invoice.company_id) });
        return;
      }
      const key = invoice.customer_name.trim().toLowerCase();
      const matches = list.data.filter((c) =>
        [c.company_name, c.name].some((n) => n?.trim().toLowerCase() === key)
      );
      if (matches.length === 1) {
        setCustomer({ kind: "company", companyId: matches[0].company_id });
      } else {
        setUseName(true);
        setTypedName(invoice.customer_name);
        setCustomer({ kind: "name", name: invoice.customer_name });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [invoiceId]);

  useEffect(() => {
    if (!customer) {
      setOpen(null);
      return;
    }
    let cancelled = false;
    setLoadingInvoices(true);
    setError(null);
    paymentsApi
      .openInvoices(customer.kind === "company" ? { company_id: customer.companyId } : { customer_name: customer.name })
      .then((res) => {
        if (cancelled) return;
        setOpen(res);
        setRows({});
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load invoices");
      })
      .finally(() => {
        if (!cancelled) setLoadingInvoices(false);
      });
    return () => {
      cancelled = true;
    };
  }, [customer]);

  const invoices: OpenInvoice[] = open && !open.needs_company ? open.invoices : [];

  useEffect(() => {
    if (preselectInvoice == null || invoices.length === 0) return;
    const target = invoices.find((i) => i.id === preselectInvoice && i.eligible);
    if (target) {
      setRows({ [target.id]: { amount: target.balance, confirm: false } });
      setAmount(target.balance);
    }
    setPreselectInvoice(null);
  }, [invoices, preselectInvoice]);

  const amountPaise = inputToPaise(amount);
  const tdsPaise = tdsDeducted ? inputToPaise(tdsAmount) : 0;
  const settledPaise = (amountPaise ?? 0) + (tdsPaise ?? 0);
  const allocatedPaise = Object.values(rows).reduce((sum, r) => sum + (inputToPaise(r.amount) ?? 0), 0);
  const remainingPaise = settledPaise - allocatedPaise;

  const sortedCompanies = useMemo(
    () => [...companies].sort((a, b) => companyLabel(a).localeCompare(companyLabel(b))),
    [companies],
  );
  const selectedCompany = customer?.kind === "company"
    ? companies.find((c) => c.company_id === customer.companyId)
    : undefined;

  const setRow = (id: number, patch: Partial<RowState>) =>
    setRows((prev) => ({ ...prev, [id]: { ...(prev[id] ?? { amount: "", confirm: false }), ...patch } }));

  const autoApply = () => {
    let left = settledPaise;
    const next: Record<number, RowState> = {};
    for (const invoice of invoices) {
      if (!invoice.eligible || left <= 0) continue;
      const take = Math.min(left, moneyToPaise(invoice.balance));
      if (take <= 0) continue;
      next[invoice.id] = { amount: paiseToInput(take), confirm: rows[invoice.id]?.confirm ?? false };
      left -= take;
    }
    setRows(next);
  };

  const submit = async () => {
    setError(null);
    const errors: Record<string, string> = {};
    if (!customer) errors.customer = "Choose a company or enter the customer name";
    if (amountPaise === null || amountPaise <= 0) errors.amount = "Enter the amount received";
    if (tdsDeducted && (tdsPaise === null || tdsPaise <= 0)) errors.tds_amount = "Enter the TDS amount";
    const allocations = Object.entries(rows)
      .map(([id, r]) => ({ invoice_id: Number(id), amount: r.amount.trim(), confirm: r.confirm }))
      .filter((a) => a.amount !== "" && inputToPaise(a.amount) !== 0);
    if (allocations.length === 0) errors.allocations = "Apply the payment to at least one invoice";
    else if (allocations.some((a) => inputToPaise(a.amount) === null)) {
      errors.allocations = "Invoice amounts need at most 2 decimals";
    } else if (remainingPaise !== 0) {
      errors.allocations = `The invoices must add up to ${formatMoney(settledPaise / 100)}`;
    }
    for (const a of allocations) {
      const invoice = invoices.find((i) => i.id === a.invoice_id);
      if (invoice?.needs_confirmation && !a.confirm) {
        errors.allocations = `Confirm that ${invoice.invoice_number} belongs to this customer`;
      }
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const payload: CreatePaymentInput = {
      ...(customer!.kind === "company" ? { company_id: customer!.companyId } : { customer_name: customer!.name }),
      payment_date: paymentDate,
      amount: paiseToInput(amountPaise!),
      tds_deducted: tdsDeducted,
      tds_amount: tdsDeducted ? paiseToInput(tdsPaise!) : null,
      method,
      reference_number: reference.trim() || undefined,
      notes: notes.trim() || undefined,
      allocations: allocations.map((a) => ({
        invoice_id: a.invoice_id,
        amount: paiseToInput(inputToPaise(a.amount)!),
        ...(a.confirm ? { confirm_customer: true } : {}),
      })),
    };
    const payloadJson = JSON.stringify(payload);
    if (attempt.current?.payload !== payloadJson) {
      attempt.current = { payload: payloadJson, key: crypto.randomUUID() };
    }
    setSaving(true);
    try {
      const saved = await paymentsApi.create(payload, attempt.current.key);
      onSaved(saved);
    } catch (e) {
      setFieldErrors(fieldErrorsOf(e));
      setError(e instanceof Error ? e.message : "Failed to record payment");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Customer</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {!useName ? (
            <div className="space-y-1.5">
              <Label>Company</Label>
              <Select
                value={customer?.kind === "company" ? String(customer.companyId) : undefined}
                onValueChange={(v) => setCustomer({ kind: "company", companyId: Number(v) })}
              >
                <SelectTrigger className="w-full md:w-[420px]">
                  <SelectValue placeholder="Select a company" />
                </SelectTrigger>
                <SelectContent>
                  {sortedCompanies.map((c) => (
                    <SelectItem key={c.company_id} value={String(c.company_id)}>
                      {companyLabel(c)}
                      {c.company_name && c.name && c.company_name !== c.name ? ` (${c.name})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="payment-customer-name">Customer name (as on the invoice)</Label>
              <div className="flex gap-2">
                <Input
                  id="payment-customer-name"
                  className="md:w-[420px]"
                  value={typedName}
                  onChange={(e) => setTypedName(e.target.value)}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={!typedName.trim()}
                  onClick={() => setCustomer({ kind: "name", name: typedName.trim() })}
                >
                  Find invoices
                </Button>
              </div>
            </div>
          )}
          <button
            type="button"
            className="text-sm text-primary hover:underline"
            onClick={() => {
              setUseName(!useName);
              setCustomer(null);
            }}
          >
            {useName ? "Choose a company instead" : "Customer isn't in Companies? Use the invoice's customer name"}
          </button>
          {fieldErrors.customer && <p className="text-sm text-destructive">{fieldErrors.customer}</p>}
          {fieldErrors.company_id && <p className="text-sm text-destructive">{fieldErrors.company_id}</p>}
          {open?.needs_company && (
            <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/40">
              <p className="font-medium">More than one company has this name. Choose which one paid:</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {open.companies.map((c) => (
                  <Button
                    key={c.company_id}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setUseName(false);
                      setCustomer({ kind: "company", companyId: c.company_id });
                    }}
                  >
                    {c.name}
                    {c.display_name !== c.name ? ` (${c.display_name})` : ""} · #{c.company_id}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Payment</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="payment-date">Payment date</Label>
            <Input
              id="payment-date"
              type="date"
              max={todayInIndia()}
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
            />
            {fieldErrors.payment_date && <p className="text-sm text-destructive">{fieldErrors.payment_date}</p>}
          </div>
          <div className="space-y-1.5">
            <Label>Method</Label>
            <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAYMENT_METHODS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payment-amount">Amount received</Label>
            <Input
              id="payment-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
            />
            {fieldErrors.amount && <p className="text-sm text-destructive">{fieldErrors.amount}</p>}
          </div>
          <div className="space-y-1.5">
            <Label>TDS deducted by the customer?</Label>
            <RadioGroup
              className="flex gap-6 pt-2"
              value={tdsDeducted ? "yes" : "no"}
              onValueChange={(v) => setTdsDeducted(v === "yes")}
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem id="tds-no" value="no" />
                <Label htmlFor="tds-no" className="font-normal">No</Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem id="tds-yes" value="yes" />
                <Label htmlFor="tds-yes" className="font-normal">Yes</Label>
              </div>
            </RadioGroup>
          </div>
          {tdsDeducted && (
            <div className="space-y-1.5">
              <Label htmlFor="payment-tds">TDS amount</Label>
              <Input
                id="payment-tds"
                inputMode="decimal"
                value={tdsAmount}
                onChange={(e) => setTdsAmount(e.target.value)}
                placeholder="0.00"
              />
              {fieldErrors.tds_amount && <p className="text-sm text-destructive">{fieldErrors.tds_amount}</p>}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="payment-reference">Reference (UTR, cheque no.)</Label>
            <Input
              id="payment-reference"
              maxLength={100}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="payment-notes">Notes</Label>
            <Textarea
              id="payment-notes"
              rows={2}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <p className="text-sm text-muted-foreground md:col-span-2">
            Settles {formatMoney(settledPaise / 100)} of invoices
            {tdsDeducted ? ` (${formatMoney((amountPaise ?? 0) / 100)} received + ${formatMoney((tdsPaise ?? 0) / 100)} TDS)` : ""}.
            Only the amount received counts as cash collected.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">Apply to invoices</CardTitle>
          <Button type="button" size="sm" variant="outline" onClick={autoApply} disabled={settledPaise <= 0 || invoices.length === 0}>
            Apply oldest first
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {!customer ? (
            <p className="text-sm text-muted-foreground">Choose the customer to see their open invoices.</p>
          ) : loadingInvoices ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          ) : invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No open Wraptron invoices for this customer. Invoices imported from Zoho Books are paid in Zoho Books.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead className="w-[160px] text-right">Apply</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((invoice) => {
                  const row = rows[invoice.id];
                  const fieldKey = Object.keys(fieldErrors).find((k) =>
                    k.startsWith("allocations.") &&
                    Number(payloadIndexInvoice(rows, k)) === invoice.id
                  );
                  return (
                    <TableRow key={invoice.id} className={invoice.eligible ? "" : "text-muted-foreground"}>
                      <TableCell>
                        <Link href={`/accounts/invoices/${invoice.id}`} className="font-mono font-medium hover:underline">
                          {invoice.invoice_number}
                        </Link>
                        {invoice.overdue && <Badge variant="destructive" className="ml-2">Overdue</Badge>}
                        {invoice.status === "partially_paid" && invoice.eligible && (
                          <Badge variant="secondary" className="ml-2">Partially paid</Badge>
                        )}
                        {!invoice.eligible && invoice.reason && <p className="mt-1 text-xs">{invoice.reason}</p>}
                        {invoice.eligible && invoice.company_id == null && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            Matched by customer name “{invoice.customer_name}”
                          </p>
                        )}
                        {invoice.eligible && invoice.needs_confirmation && (
                          <label className="mt-2 flex items-start gap-2 text-xs">
                            <Checkbox
                              checked={row?.confirm ?? false}
                              onCheckedChange={(v) => setRow(invoice.id, { confirm: v === true })}
                            />
                            <span>
                              Several companies are named “{invoice.customer_name}”. I confirm this invoice belongs to
                              {" "}{selectedCompany ? companyLabel(selectedCompany) : "this company"}.
                            </span>
                          </label>
                        )}
                        {fieldKey && <p className="mt-1 text-xs text-destructive">{fieldErrors[fieldKey]}</p>}
                      </TableCell>
                      <TableCell>{invoice.due_date ?? "—"}</TableCell>
                      <TableCell className="text-right">{formatMoney(invoice.total)}</TableCell>
                      <TableCell className="text-right">{formatMoney(invoice.balance)}</TableCell>
                      <TableCell className="text-right">
                        <Input
                          inputMode="decimal"
                          className="ml-auto w-[140px] text-right"
                          disabled={!invoice.eligible}
                          value={row?.amount ?? ""}
                          placeholder="0.00"
                          onChange={(e) => setRow(invoice.id, { amount: e.target.value })}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          <div className="flex flex-wrap justify-end gap-6 text-sm">
            <span>Applied: <strong>{formatMoney(allocatedPaise / 100)}</strong></span>
            <span className={remainingPaise === 0 ? "text-muted-foreground" : "text-destructive"}>
              {remainingPaise >= 0 ? "Left to apply" : "Over by"}: <strong>{formatMoney(Math.abs(remainingPaise) / 100)}</strong>
            </span>
          </div>
          {fieldErrors.allocations && <p className="text-sm text-destructive">{fieldErrors.allocations}</p>}
        </CardContent>
      </Card>

      {error && (
        <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button asChild variant="outline">
          <Link href="/accounts/payments">Cancel</Link>
        </Button>
        <Button type="button" onClick={submit} disabled={saving || !customer}>
          {saving ? "Recording…" : "Record payment"}
        </Button>
      </div>
    </div>
  );
}

/** Server field keys are "allocations.<index>.<field>" in submit order. */
function payloadIndexInvoice(rows: Record<number, RowState>, key: string): number | null {
  const index = Number(key.split(".")[1]);
  const ids = Object.entries(rows)
    .filter(([, r]) => r.amount.trim() !== "" && inputToPaise(r.amount) !== 0)
    .map(([id]) => Number(id));
  return Number.isInteger(index) ? ids[index] ?? null : null;
}
