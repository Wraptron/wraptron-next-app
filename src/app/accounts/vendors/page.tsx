"use client";

import { useCallback, useEffect, useState } from "react";
import { PageShell } from "@/components/page-shell";
import { usePageTitle } from "@/contexts/page-title-context";
import { usePermission } from "@/hooks/use-permission";
import { ApiError, vendorsApi, type Vendor, type VendorInput } from "@/lib/api";
import { GST_STATES, GST_TREATMENTS, GST_TREATMENT_LABELS, requiresGstin, stateLabel, type GstTreatment } from "@/lib/gst";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";

type VendorDraft = {
  name: string;
  gst_treatment: GstTreatment;
  gstin: string;
  state_code: string;
  contact_person: string;
  email: string;
  phone: string;
  address: string;
  payment_terms_days: string;
  is_active: boolean;
};

const emptyDraft: VendorDraft = {
  name: "",
  gst_treatment: "registered",
  gstin: "",
  state_code: "",
  contact_person: "",
  email: "",
  phone: "",
  address: "",
  payment_terms_days: "",
  is_active: true,
};

function draftFromVendor(v: Vendor): VendorDraft {
  return {
    name: v.name,
    gst_treatment: v.gst_treatment,
    gstin: v.gstin ?? "",
    state_code: v.state_code ?? "",
    contact_person: v.contact_person ?? "",
    email: v.email ?? "",
    phone: v.phone ?? "",
    address: v.address ?? "",
    payment_terms_days: v.payment_terms_days == null ? "" : String(v.payment_terms_days),
    is_active: v.is_active,
  };
}

function toInput(d: VendorDraft): VendorInput {
  const blank = (s: string) => (s.trim() ? s.trim() : null);
  return {
    name: d.name.trim(),
    gst_treatment: d.gst_treatment,
    gstin: d.gst_treatment === "unregistered" || d.gst_treatment === "export" ? null : blank(d.gstin.toUpperCase()),
    state_code: d.gst_treatment === "export" ? null : blank(d.state_code),
    contact_person: blank(d.contact_person),
    email: blank(d.email),
    phone: blank(d.phone),
    address: blank(d.address),
    payment_terms_days: d.payment_terms_days.trim() === "" ? null : Number(d.payment_terms_days),
    is_active: d.is_active,
  };
}

export default function VendorsPage() {
  const can = usePermission();
  const { setTitle } = usePageTitle();
  const [vendors, setVendors] = useState<Vendor[] | null>(null);
  const [search, setSearch] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Vendor | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draft, setDraft] = useState<VendorDraft>(emptyDraft);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Vendor | null>(null);

  useEffect(() => {
    setTitle("Vendors");
    return () => setTitle(null);
  }, [setTitle]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await vendorsApi.getAll({ search: search.trim() || undefined, include_inactive: includeInactive });
      setVendors(res.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load vendors");
      setVendors([]);
    }
  }, [search, includeInactive]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 250);
    return () => clearTimeout(timer);
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setDraft(emptyDraft);
    setFieldErrors({});
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (vendor: Vendor) => {
    setEditing(vendor);
    setDraft(draftFromVendor(vendor));
    setFieldErrors({});
    setFormError(null);
    setDialogOpen(true);
  };

  const onSave = async () => {
    setSaving(true);
    setFieldErrors({});
    setFormError(null);
    try {
      const input = toInput(draft);
      if (editing) await vendorsApi.update(editing.id, input);
      else await vendorsApi.create(input);
      setDialogOpen(false);
      await load();
    } catch (e) {
      const fields = e instanceof ApiError
        ? (e.data as { fields?: Record<string, string> } | undefined)?.fields
        : undefined;
      if (fields) setFieldErrors(fields);
      setFormError(e instanceof Error ? e.message : "Failed to save vendor");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!deleting) return;
    try {
      await vendorsApi.delete(deleting.id);
      setDeleting(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete vendor");
      setDeleting(null);
    }
  };

  const update = (patch: Partial<VendorDraft>) => setDraft((prev) => ({ ...prev, ...patch }));
  const fieldError = (name: string) =>
    fieldErrors[name] ? <p className="text-sm text-destructive">{fieldErrors[name]}</p> : null;

  return (
    <PageShell className="space-y-6 bg-background text-foreground">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Vendors</h1>
          <p className="mt-1 text-muted-foreground">Suppliers you record expense bills from.</p>
        </div>
        {can("bills.create") && (
          <Button onClick={openNew}>
            <Plus className="mr-2 h-4 w-4" />
            New vendor
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <Input
          className="md:max-w-sm"
          placeholder="Search name or GSTIN…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex items-center gap-2">
          <Checkbox
            id="include-inactive"
            checked={includeInactive}
            onCheckedChange={(checked) => setIncludeInactive(checked === true)}
          />
          <Label htmlFor="include-inactive" className="font-normal">Show inactive</Label>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {vendors === null
        ? <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        : vendors.length === 0
        ? <p className="text-sm text-muted-foreground">No vendors found.</p>
        : (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>GST treatment</TableHead>
                  <TableHead>GSTIN</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead>Terms</TableHead>
                  <TableHead className="text-right">Bills</TableHead>
                  <TableHead className="w-[100px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {vendors.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell className="font-medium">
                      {v.name}
                      {!v.is_active && <Badge variant="outline" className="ml-2">Inactive</Badge>}
                    </TableCell>
                    <TableCell>{GST_TREATMENT_LABELS[v.gst_treatment]}</TableCell>
                    <TableCell className="font-mono text-xs">{v.gstin || "—"}</TableCell>
                    <TableCell>{v.state_code ? stateLabel(v.state_code) : "—"}</TableCell>
                    <TableCell>{v.payment_terms_days == null ? "—" : `Net ${v.payment_terms_days}`}</TableCell>
                    <TableCell className="text-right tabular-nums">{v.bill_count}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        {can("bills.update") && (
                          <Button variant="ghost" size="icon" aria-label={`Edit ${v.name}`} onClick={() => openEdit(v)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                        {can("bills.delete") && v.bill_count === 0 && (
                          <Button variant="ghost" size="icon" aria-label={`Delete ${v.name}`} onClick={() => setDeleting(v)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

      <Dialog open={dialogOpen} onOpenChange={(open) => !saving && setDialogOpen(open)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.name}` : "New vendor"}</DialogTitle>
            <DialogDescription>
              Bills copy these details when saved; editing a vendor doesn&apos;t change existing bills.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {formError && <p className="text-sm text-destructive">{formError}</p>}
            <div className="space-y-2">
              <Label>Name *</Label>
              <Input value={draft.name} onChange={(e) => update({ name: e.target.value })} />
              {fieldError("name")}
            </div>
            <div className="space-y-2">
              <Label>GST treatment *</Label>
              <Select value={draft.gst_treatment} onValueChange={(value) => update({ gst_treatment: value as GstTreatment })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GST_TREATMENTS.map((t) => (
                    <SelectItem key={t} value={t}>{GST_TREATMENT_LABELS[t]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldError("gst_treatment")}
            </div>
            {requiresGstin(draft.gst_treatment) && (
              <div className="space-y-2">
                <Label>GSTIN *</Label>
                <Input
                  className="font-mono uppercase"
                  value={draft.gstin}
                  maxLength={15}
                  onChange={(e) => {
                    const gstin = e.target.value.toUpperCase();
                    const prefix = gstin.slice(0, 2);
                    update({
                      gstin,
                      state_code: !draft.state_code && GST_STATES.some((s) => s.code === prefix) ? prefix : draft.state_code,
                    });
                  }}
                />
                {fieldError("gstin")}
              </div>
            )}
            {draft.gst_treatment !== "export" && (
              <div className="space-y-2">
                <Label>State</Label>
                <Select
                  value={draft.state_code || "__none__"}
                  onValueChange={(value) => update({ state_code: value === "__none__" ? "" : value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Not set</SelectItem>
                    {GST_STATES.map((s) => (
                      <SelectItem key={s.code} value={s.code}>{s.name} ({s.code})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Decides CGST + SGST (same state as the place of supply) or IGST.</p>
                {fieldError("state_code")}
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Contact person</Label>
                <Input value={draft.contact_person} onChange={(e) => update({ contact_person: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Payment terms (days)</Label>
                <Input
                  type="number"
                  min={0}
                  max={365}
                  value={draft.payment_terms_days}
                  onChange={(e) => update({ payment_terms_days: e.target.value })}
                />
                {fieldError("payment_terms_days")}
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input type="email" value={draft.email} onChange={(e) => update({ email: e.target.value })} />
                {fieldError("email")}
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input value={draft.phone} onChange={(e) => update({ phone: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Address</Label>
              <Textarea rows={2} value={draft.address} onChange={(e) => update({ address: e.target.value })} />
            </div>
            {editing && (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="vendor-active"
                  checked={draft.is_active}
                  onCheckedChange={(checked) => update({ is_active: checked === true })}
                />
                <Label htmlFor="vendor-active" className="font-normal">Active (inactive vendors can&apos;t be used on new bills)</Label>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={onSave} disabled={saving}>{saving ? "Saving…" : "Save vendor"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {deleting?.name}</DialogTitle>
            <DialogDescription>This vendor has no bills. Delete it? This cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="destructive" onClick={onDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
