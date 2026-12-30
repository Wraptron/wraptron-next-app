"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ApiError,
  billsApi,
  EXPENSE_ACCOUNT_OPTIONS,
  invoiceSettingsApi,
  PAID_THROUGH_OPTIONS,
  vendorsApi,
  type Bill,
  type BillExpenseType,
  type CreateBillInput,
  type Vendor,
} from "@/lib/api";
import { GST_STATES, GST_TREATMENT_LABELS, stateLabel, type GstTreatment } from "@/lib/gst";
import { ALLOWED_GST_RATES, calculateInvoiceTax } from "@/lib/gst-tax";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Plus, Trash2 } from "lucide-react";

type LineDraft = {
  item_description: string;
  hsn: string;
  quantity: string;
  rate: string;
  gst_rate: string;
  itc_eligible: boolean;
};

type Draft = {
  vendor_id: string;
  vendor_bill_number: string;
  bill_date: string;
  due_date: string;
  place_of_supply_code: string;
  reverse_charge: boolean;
  expense_type: BillExpenseType;
  paid_through: string;
  expense_account: string;
  round_off: string;
  items: LineDraft[];
};

const emptyLine: LineDraft = {
  item_description: "",
  hsn: "",
  quantity: "1",
  rate: "",
  gst_rate: "0",
  itc_eligible: false,
};

const cellInputClass = "h-9 rounded-none border-0 px-2 shadow-none focus-visible:ring-0";

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);

function draftFromBill(bill: Bill): Draft {
  return {
    vendor_id: bill.vendor_id ? String(bill.vendor_id) : "",
    vendor_bill_number: bill.vendor_bill_number ?? "",
    bill_date: bill.bill_date?.slice(0, 10) ?? "",
    due_date: bill.due_date?.slice(0, 10) ?? "",
    place_of_supply_code: bill.place_of_supply_code ?? "",
    reverse_charge: Boolean(bill.reverse_charge),
    expense_type: bill.expense_type === "goods" ? "goods" : "services",
    paid_through: bill.paid_through ?? "",
    expense_account: bill.expense_account ?? "",
    round_off: bill.round_off ? String(bill.round_off) : "",
    items: (bill.items ?? []).map((item) => ({
      item_description: item.item_description,
      hsn: item.hsn ?? "",
      quantity: String(item.quantity ?? ""),
      rate: String(item.rate ?? ""),
      gst_rate: String(Number(item.gst_rate ?? 0)),
      itc_eligible: item.itc_eligible !== false,
    })),
  };
}

function newDraft(): Draft {
  return {
    vendor_id: "",
    vendor_bill_number: "",
    bill_date: new Date().toISOString().slice(0, 10),
    due_date: "",
    place_of_supply_code: "",
    reverse_charge: false,
    expense_type: "services",
    paid_through: "",
    expense_account: "",
    round_off: "",
    items: [{ ...emptyLine }],
  };
}

export interface BillFormProps {
  /** Present when editing a draft. */
  bill?: Bill;
  onSaved: (bill: Bill) => void;
  cancelHref: string;
}

export function BillForm({ bill, onSaved, cancelHref }: BillFormProps) {
  const [draft, setDraft] = useState<Draft>(() => (bill ? draftFromBill(bill) : newDraft()));
  const [vendors, setVendors] = useState<Vendor[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  // One key per form session, so a retried create doesn't make a second bill.
  const idempotencyKey = useRef<string>(crypto.randomUUID());

  const [ourStateCode, setOurStateCode] = useState<string | null>(null);
  const [addVendorOpen, setAddVendorOpen] = useState(false);
  const [newVendorName, setNewVendorName] = useState("");
  const [newVendorTreatment, setNewVendorTreatment] = useState<GstTreatment>("registered");
  const [newVendorState, setNewVendorState] = useState("");
  const [newVendorGstin, setNewVendorGstin] = useState("");
  const [newVendorSaving, setNewVendorSaving] = useState(false);
  const [newVendorError, setNewVendorError] = useState<string | null>(null);
  const [newVendorFields, setNewVendorFields] = useState<Record<string, string>>({});

  useEffect(() => {
    vendorsApi
      .getAll()
      .then((res) => setVendors(res.data))
      .catch(() => setVendors([]));
    // Needs invoices.read or sales.read; without it the preview waits for an explicit place of supply.
    invoiceSettingsApi
      .get()
      .then((settings) => {
        const code = settings?.seller_state_code ?? null;
        setOurStateCode(code);
        if (!bill && code) {
          setDraft((prev) =>
            prev.place_of_supply_code ? prev : { ...prev, place_of_supply_code: code },
          );
        }
      })
      .catch(() => setOurStateCode(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const vendor = useMemo(
    () => vendors?.find((v) => String(v.id) === draft.vendor_id) ?? null,
    [vendors, draft.vendor_id],
  );

  const preview = useMemo(() => {
    if (!vendor) return null;
    return calculateInvoiceTax({
      seller_state_code: vendor.state_code,
      place_of_supply_code: draft.place_of_supply_code || ourStateCode,
      gst_treatment: vendor.gst_treatment,
      items: draft.items.filter((i) => i.item_description.trim()),
      round_off: draft.round_off,
    });
  }, [vendor, draft.items, draft.place_of_supply_code, draft.round_off, ourStateCode]);

  const update = (patch: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...patch }));
  const updateLine = (idx: number, patch: Partial<LineDraft>) =>
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));

  const canClaimItc = vendor?.gst_treatment === "registered";
  const vendorBlocked = vendor?.gst_treatment === "sez" || vendor?.gst_treatment === "export";

  const applyVendorSelection = (nextId: string, nextList?: Vendor[]) => {
    const list = nextList ?? vendors;
    const next = list?.find((v) => String(v.id) === nextId);
    update({
      vendor_id: nextId,
      items: next?.gst_treatment === "unregistered"
        ? draft.items.map((i) => ({ ...i, gst_rate: "0", itc_eligible: false }))
        : draft.items,
    });
    setFieldErrors((prev) => {
      if (!prev.vendor_id) return prev;
      const copy = { ...prev };
      delete copy.vendor_id;
      return copy;
    });
  };

  const handleCreateVendor = async () => {
    if (!newVendorName.trim()) {
      setNewVendorFields({ name: "Vendor name is required" });
      setNewVendorError("Vendor name is required");
      return;
    }
    setNewVendorSaving(true);
    setNewVendorError(null);
    setNewVendorFields({});
    try {
      const created = await vendorsApi.create({
        name: newVendorName.trim(),
        gst_treatment: newVendorTreatment,
        state_code: newVendorTreatment === "export" ? null : newVendorState || null,
        gstin: newVendorTreatment === "registered" || newVendorTreatment === "sez"
          ? newVendorGstin.trim() || null
          : null,
      });
      const updatedList = [...(vendors ?? []), created].sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      setVendors(updatedList);
      applyVendorSelection(String(created.id), updatedList);
      setAddVendorOpen(false);
      setNewVendorName("");
      setNewVendorTreatment("registered");
      setNewVendorState(ourStateCode ?? "");
      setNewVendorGstin("");
    } catch (e) {
      const data = e instanceof ApiError ? (e.data as { fields?: Record<string, string> } | undefined) : undefined;
      if (data?.fields) setNewVendorFields(data.fields);
      setNewVendorError(e instanceof Error ? e.message : "Failed to create vendor");
    } finally {
      setNewVendorSaving(false);
    }
  };

  const onSave = async () => {
    if (!draft.vendor_id) {
      setFieldErrors({ vendor_id: "Choose a vendor" });
      setError("Choose a vendor before saving the bill.");
      return;
    }
    if (!draft.items.some((item) => item.item_description.trim())) {
      setError("Add at least one line with a description.");
      return;
    }
    setSaving(true);
    setError(null);
    setFieldErrors({});
    const payload: CreateBillInput = {
      vendor_id: Number(draft.vendor_id),
      vendor_bill_number: draft.vendor_bill_number.trim() || null,
      bill_date: draft.bill_date || undefined,
      due_date: draft.due_date || null,
      place_of_supply_code: draft.place_of_supply_code || null,
      reverse_charge: draft.reverse_charge,
      expense_type: draft.expense_type,
      paid_through: draft.paid_through || null,
      expense_account: draft.expense_account || null,
      round_off: draft.round_off.trim() || null,
      items: draft.items
        .filter((item) => item.item_description.trim())
        .map((item) => ({
          item_description: item.item_description.trim(),
          hsn: item.hsn.trim(),
          quantity: item.quantity,
          rate: item.rate,
          gst_rate: item.gst_rate,
          itc_eligible: canClaimItc ? item.itc_eligible : false,
        })),
    };
    try {
      const saved = bill
        ? await billsApi.update(bill.id, payload)
        : await billsApi.create(payload, idempotencyKey.current);
      onSaved(saved);
    } catch (e) {
      const data = e instanceof ApiError ? (e.data as { fields?: Record<string, string> } | undefined) : undefined;
      if (data?.fields) setFieldErrors(data.fields);
      setError(e instanceof Error ? e.message : "Failed to save the bill");
    } finally {
      setSaving(false);
    }
  };

  const lineError = (idx: number) =>
    Object.entries(fieldErrors)
      .filter(([key]) => key.startsWith(`items.${idx}.`))
      .map(([, message]) => message)
      .join(" ");

  const isIgst = preview?.status === "calculated" && preview.supply_type === "inter_state";

  return (
    <div className="space-y-6">
      {error ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{bill ? `Edit ${bill.bill_number}` : "New expense bill"}</CardTitle>
          <CardDescription>
            Saved as a draft. Open the bill once it matches the vendor&apos;s bill; open bills can only be voided.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2 md:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <Label>Vendor *</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setNewVendorError(null);
                    setNewVendorFields({});
                    if (!newVendorState && ourStateCode) setNewVendorState(ourStateCode);
                    setAddVendorOpen(true);
                  }}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Add vendor
                </Button>
              </div>
              <Select
                value={draft.vendor_id || undefined}
                onValueChange={(value) => applyVendorSelection(value)}
              >
                <SelectTrigger aria-invalid={Boolean(fieldErrors.vendor_id)}>
                  <SelectValue
                    placeholder={vendors === null
                      ? "Loading vendors…"
                      : "Select a vendor"}
                  />
                </SelectTrigger>
                <SelectContent>
                  {vendors?.map((v) => (
                    <SelectItem key={v.id} value={String(v.id)}>
                      {v.name}
                      {v.gstin ? ` · ${v.gstin}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldErrors.vendor_id && <p className="text-sm text-destructive">{fieldErrors.vendor_id}</p>}
              {vendors !== null && vendors.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No vendors yet. Click <strong>Add vendor</strong> above or manage them on the{" "}
                  <Link className="underline" href="/accounts/vendors">Vendors</Link> page.
                </p>
              )}
              {vendor && (
                <p className="text-xs text-muted-foreground">
                  {GST_TREATMENT_LABELS[vendor.gst_treatment]}
                  {vendor.state_code ? ` · ${stateLabel(vendor.state_code)}` : " · no state set"}
                  {vendor.payment_terms_days != null ? ` · Net ${vendor.payment_terms_days}` : ""}
                </p>
              )}
              {vendorBlocked && (
                <p className="text-sm text-destructive">Bills from SEZ or overseas vendors aren&apos;t supported yet.</p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Expense account</Label>
              <Select
                value={draft.expense_account || "none"}
                onValueChange={(value) =>
                  update({ expense_account: value === "none" ? "" : value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choose a category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not specified</SelectItem>
                  {EXPENSE_ACCOUNT_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldErrors.expense_account && (
                <p className="text-sm text-destructive">{fieldErrors.expense_account}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Paid through</Label>
              <Select
                value={draft.paid_through || "none"}
                onValueChange={(value) =>
                  update({ paid_through: value === "none" ? "" : value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select payment source" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not specified</SelectItem>
                  {PAID_THROUGH_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldErrors.paid_through && (
                <p className="text-sm text-destructive">{fieldErrors.paid_through}</p>
              )}
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label>Expense type</Label>
              <RadioGroup
                className="flex gap-6 pt-1"
                value={draft.expense_type}
                onValueChange={(value) =>
                  update({ expense_type: value as BillExpenseType })}
              >
                <div className="flex items-center gap-2">
                  <RadioGroupItem id="bill-expense-services" value="services" />
                  <Label htmlFor="bill-expense-services" className="font-normal">
                    Services
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem id="bill-expense-goods" value="goods" />
                  <Label htmlFor="bill-expense-goods" className="font-normal">
                    Goods
                  </Label>
                </div>
              </RadioGroup>
              {fieldErrors.expense_type && (
                <p className="text-sm text-destructive">{fieldErrors.expense_type}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Vendor bill number</Label>
              <Input
                value={draft.vendor_bill_number}
                onChange={(e) => update({ vendor_bill_number: e.target.value })}
                placeholder="As printed on the vendor's bill"
              />
              {fieldErrors.vendor_bill_number && (
                <p className="text-sm text-destructive">{fieldErrors.vendor_bill_number}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Place of supply</Label>
              <Select
                value={draft.place_of_supply_code || "__default__"}
                onValueChange={(value) => update({ place_of_supply_code: value === "__default__" ? "" : value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select place of supply" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__default__">Select place of supply</SelectItem>
                  {GST_STATES.map((s) => (
                    <SelectItem key={s.code} value={s.code}>
                      {s.name} ({s.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldErrors.place_of_supply_code && (
                <p className="text-sm text-destructive">{fieldErrors.place_of_supply_code}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Bill date</Label>
              <Input type="date" value={draft.bill_date} onChange={(e) => update({ bill_date: e.target.value })} />
              {fieldErrors.bill_date && <p className="text-sm text-destructive">{fieldErrors.bill_date}</p>}
            </div>
            <div className="space-y-2">
              <Label>Due date</Label>
              <Input type="date" value={draft.due_date} onChange={(e) => update({ due_date: e.target.value })} />
              <p className="text-xs text-muted-foreground">Leave blank to use the vendor&apos;s payment terms.</p>
              {fieldErrors.due_date && <p className="text-sm text-destructive">{fieldErrors.due_date}</p>}
            </div>
            <div className="flex items-center gap-2 md:col-span-2">
              <Checkbox
                id="reverse-charge"
                checked={draft.reverse_charge}
                onCheckedChange={(checked) => update({ reverse_charge: checked === true })}
              />
              <Label htmlFor="reverse-charge" className="font-normal">
                Reverse charge applies (recorded only; tax is not calculated for it)
              </Label>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-base">Lines</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  update({
                    items: [...draft.items, { ...emptyLine }],
                  })}
              >
                <Plus className="mr-1 h-4 w-4" />
                Add line
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow className="border-0 hover:bg-transparent">
                  <TableHead className="h-auto min-w-[200px] p-0">Description</TableHead>
                  <TableHead className="h-auto w-[100px] p-0">HSN/SAC</TableHead>
                  <TableHead className="h-auto w-[80px] p-0">Qty</TableHead>
                  <TableHead className="h-auto w-[100px] p-0">Rate</TableHead>
                  <TableHead className="h-auto w-[90px] p-0">GST</TableHead>
                  <TableHead className="h-auto w-[60px] p-0 text-center">ITC</TableHead>
                  <TableHead className="h-auto w-[100px] p-0 text-right">Amount</TableHead>
                  <TableHead className="h-auto w-[36px] p-0" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {draft.items.map((item, idx) => {
                  const message = lineError(idx);
                  const rateOptions = ALLOWED_GST_RATES.map(String);
                  const showOdd = !rateOptions.includes(String(Number(item.gst_rate)));
                  return (
                    <TableRow key={idx} className="border-0 hover:bg-transparent">
                      <TableCell className="p-0">
                        <Input
                          value={item.item_description}
                          onChange={(e) => updateLine(idx, { item_description: e.target.value })}
                          placeholder="Description"
                          className={cellInputClass}
                        />
                        {message && <p className="px-2 pb-1 text-xs text-destructive">{message}</p>}
                      </TableCell>
                      <TableCell className="p-0">
                        <Input
                          value={item.hsn}
                          onChange={(e) => updateLine(idx, { hsn: e.target.value })}
                          placeholder="Optional"
                          className={cellInputClass}
                        />
                      </TableCell>
                      <TableCell className="p-0">
                        <Input
                          type="number"
                          value={item.quantity}
                          onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                          className={cellInputClass}
                        />
                      </TableCell>
                      <TableCell className="p-0">
                        <Input
                          type="number"
                          value={item.rate}
                          onChange={(e) => updateLine(idx, { rate: e.target.value })}
                          className={cellInputClass}
                        />
                      </TableCell>
                      <TableCell className="p-0">
                        <Select
                          value={String(Number(item.gst_rate))}
                          onValueChange={(value) =>
                            updateLine(idx, {
                              gst_rate: value,
                              ...(Number(value) === 0 ? { itc_eligible: false } : {}),
                            })}
                        >
                          <SelectTrigger className="h-9 rounded-none border-0 shadow-none">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {showOdd && (
                              <SelectItem value={String(Number(item.gst_rate))}>
                                {Number(item.gst_rate)}% (not allowed)
                              </SelectItem>
                            )}
                            {rateOptions.map((rate) => (
                              <SelectItem
                                key={rate}
                                value={rate}
                                disabled={vendor?.gst_treatment === "unregistered" && rate !== "0"}
                              >
                                {rate}%
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="p-0 text-center">
                        <Checkbox
                          aria-label="Input tax credit eligible"
                          checked={canClaimItc && Number(item.gst_rate) > 0 ? item.itc_eligible : false}
                          disabled={!canClaimItc || Number(item.gst_rate) === 0}
                          onCheckedChange={(checked) => updateLine(idx, { itc_eligible: checked === true })}
                        />
                      </TableCell>
                      <TableCell className="p-0 px-2 text-right tabular-nums">
                        {money(Number(item.quantity || 0) * Number(item.rate || 0))}
                      </TableCell>
                      <TableCell className="p-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9"
                          disabled={draft.items.length === 1}
                          onClick={() => update({ items: draft.items.filter((_, i) => i !== idx) })}
                          aria-label="Remove line"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            {!canClaimItc && vendor && (
              <p className="text-xs text-muted-foreground">
                Input tax credit can only be claimed on bills from registered vendors.
              </p>
            )}
          </div>

          <div className="flex flex-col items-end gap-3">
            <div className="w-full max-w-xs space-y-2">
              <Label>Round off</Label>
              <Input
                type="number"
                step="0.01"
                value={draft.round_off}
                onChange={(e) => update({ round_off: e.target.value })}
                placeholder="0.00"
              />
            </div>
            <div className="w-full max-w-xs space-y-1 rounded-md border bg-muted/40 p-3 text-sm">
              {preview && (preview.status === "calculated" || preview.status === "pending") ? (
                <>
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>{money(preview.subtotal)}</span>
                  </div>
                  {isIgst ? (
                    <div className="flex justify-between">
                      <span>IGST</span>
                      <span>{money(preview.igst_total ?? 0)}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between">
                        <span>CGST</span>
                        <span>{money(preview.cgst_total)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>SGST</span>
                        <span>{money(preview.sgst_total)}</span>
                      </div>
                    </>
                  )}
                  {preview.round_off ? (
                    <div className="flex justify-between">
                      <span>Round off</span>
                      <span>{money(preview.round_off)}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between font-semibold">
                    <span>Total</span>
                    <span>{money(preview.total)}</span>
                  </div>
                  {preview.status === "pending" && (
                    <p className="pt-1 text-xs text-muted-foreground">
                      Tax isn&apos;t calculated yet: {vendor?.state_code ? "choose a place of supply" : "set the vendor's state"}.
                    </p>
                  )}
                </>
              ) : preview?.status === "invalid" ? (
                <p className="text-xs text-destructive">{Object.values(preview.errors)[0]}</p>
              ) : (
                <p className="text-xs text-muted-foreground">Choose a vendor to see the tax.</p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" asChild disabled={saving}>
              <Link href={cancelHref}>Cancel</Link>
            </Button>
            <Button onClick={onSave} disabled={saving || vendorBlocked}>
              {saving ? "Saving…" : bill ? "Save draft" : "Save as draft"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog open={addVendorOpen} onOpenChange={setAddVendorOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add vendor</DialogTitle>
            <DialogDescription>
              Create a vendor without leaving this bill. For Salaries, choose Unregistered (0% GST).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {newVendorError && (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {newVendorError}
              </p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="quick-vendor-name">Vendor name *</Label>
              <Input
                id="quick-vendor-name"
                value={newVendorName}
                onChange={(e) => setNewVendorName(e.target.value)}
                placeholder="e.g. ACT Fibernet, AWS India, Payroll / Employees"
              />
              {newVendorFields.name && <p className="text-xs text-destructive">{newVendorFields.name}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>GST treatment *</Label>
              <Select
                value={newVendorTreatment}
                onValueChange={(value) => {
                  const treatment = value as GstTreatment;
                  setNewVendorTreatment(treatment);
                  if (treatment === "unregistered" || treatment === "export") setNewVendorGstin("");
                  if (treatment === "export") setNewVendorState("");
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(GST_TREATMENT_LABELS) as GstTreatment[]).map((treatment) => (
                    <SelectItem key={treatment} value={treatment}>
                      {GST_TREATMENT_LABELS[treatment]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {newVendorFields.gst_treatment && (
                <p className="text-xs text-destructive">{newVendorFields.gst_treatment}</p>
              )}
            </div>
            {newVendorTreatment !== "export" && (
              <div className="space-y-1.5">
                <Label>State *</Label>
                <Select value={newVendorState || undefined} onValueChange={setNewVendorState}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a state" />
                  </SelectTrigger>
                  <SelectContent>
                    {GST_STATES.map((s) => (
                      <SelectItem key={s.code} value={s.code}>
                        {s.name} ({s.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {newVendorFields.state_code && (
                  <p className="text-xs text-destructive">{newVendorFields.state_code}</p>
                )}
              </div>
            )}
            {(newVendorTreatment === "registered" || newVendorTreatment === "sez") && (
              <div className="space-y-1.5">
                <Label htmlFor="quick-vendor-gstin">GSTIN *</Label>
                <Input
                  id="quick-vendor-gstin"
                  value={newVendorGstin}
                  onChange={(e) => setNewVendorGstin(e.target.value.toUpperCase())}
                  placeholder="e.g. 33AAACT1234A1Z5"
                  maxLength={15}
                />
                {newVendorFields.gstin && (
                  <p className="text-xs text-destructive">{newVendorFields.gstin}</p>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAddVendorOpen(false)} disabled={newVendorSaving}>
              Cancel
            </Button>
            <Button type="button" onClick={handleCreateVendor} disabled={newVendorSaving}>
              {newVendorSaving ? "Saving…" : "Save vendor"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
