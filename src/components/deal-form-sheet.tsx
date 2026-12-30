"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useSheetPush } from "@/contexts/sheet-push-context";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Loader2, ChevronsUpDown, Plus, X } from "lucide-react";
import {
  dealsApi,
  contactsApi,
  companiesApi,
  getApiErrorMessage,
  type Deal,
  type CreateDealInput,
  type CreateContactInput,
  type CreateCompanyInput,
  type Contact,
  type Company,
} from "@/lib/api";
import { useCurrency } from "@/contexts/currency-context";
import { usePermission } from "@/hooks/use-permission";
import { DEFAULT_DEAL_STAGES, useSalesStages } from "@/hooks/use-sales-stages";
import { LostReasonDialog } from "@/components/lost-reason-dialog";
import { WonScopeDialog } from "@/components/won-scope-dialog";
import {
  isLostDealStage,
  isLostDealState,
  needsScopeForWonTransition,
} from "@/lib/deal-stage";

const MAIN_CONTENT_PORTAL_ID = "main-content-portal";
const DEAL_FORM_ID = "deal-form-sheet-form";

export interface DealFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (savedDeal?: Deal) => void;
  deal?: Deal | null;
}

const initialFormState = {
  title: "" as string,
  stage: "New Lead" as string,
  contact_ids: [] as number[],
  company_id: null as number | null,
  value: "" as string,
  expected_close_date: "" as string,
  description: "" as string,
};

export function DealFormSheet({
  open,
  onOpenChange,
  onSuccess,
  deal,
}: DealFormSheetProps) {
  const { currency: defaultCurrency } = useCurrency();
  const can = usePermission();
  const canCreateCompany = can("sales.create");
  const [loading, setLoading] = useState(false);
  const [pendingLostPayload, setPendingLostPayload] =
    useState<CreateDealInput | null>(null);
  const [lostDialogError, setLostDialogError] = useState<string | null>(null);
  const [pendingWonPayload, setPendingWonPayload] =
    useState<CreateDealInput | null>(null);
  const [wonDialogError, setWonDialogError] = useState<string | null>(null);
  const [formData, setFormData] = useState(initialFormState);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const [contactOpen, setContactOpen] = useState(false);
  const [companyOpen, setCompanyOpen] = useState(false);
  const [createContactOpen, setCreateContactOpen] = useState(false);
  const [createCompanyOpen, setCreateCompanyOpen] = useState(false);
  const [createContactLoading, setCreateContactLoading] = useState(false);
  const [createCompanyLoading, setCreateCompanyLoading] = useState(false);
  const [newContact, setNewContact] = useState({
    first_name: "",
    last_name: "",
    email: "",
    mobile: "",
  });
  const [newCompany, setNewCompany] = useState({
    company_name: "",
    contact_name: "",
    phone: "",
  });
  const setSheetOpen = useSheetPush()?.setSheetOpen;
  const { stageNames, defaultStageName, loading: stagesLoading } =
    useSalesStages(open);

  const stageSelectOptions = useMemo(() => {
    if (formData.stage && !stageNames.includes(formData.stage)) {
      return [...stageNames, formData.stage];
    }
    return stageNames;
  }, [stageNames, formData.stage]);

  useEffect(() => {
    setContainer(document.getElementById(MAIN_CONTENT_PORTAL_ID));
  }, []);

  useEffect(() => {
    if (!open) {
      setSheetOpen?.(false);
      return;
    }
    const portal = document.getElementById(MAIN_CONTENT_PORTAL_ID);
    const sheetEl = portal?.querySelector("[data-slot='sheet-content']");
    if (!sheetEl) {
      const t = setTimeout(() => {
        const el = portal?.querySelector("[data-slot='sheet-content']");
        if (el) setSheetOpen?.(true, Math.ceil((el as HTMLElement).getBoundingClientRect().width));
      }, 350);
      return () => {
        clearTimeout(t);
        setSheetOpen?.(false);
      };
    }
    const updateWidth = () => setSheetOpen?.(true, Math.ceil((sheetEl as HTMLElement).getBoundingClientRect().width));
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(sheetEl);
    return () => {
      ro.disconnect();
      setSheetOpen?.(false);
    };
  }, [open, setSheetOpen]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    Promise.all([
      contactsApi.getAll({ limit: 1000 }),
      companiesApi.getAll({ limit: 1000 }),
    ])
      .then(([contactsRes, companiesRes]) => {
        if (cancelled) return;
        setContacts(contactsRes.data);
        setCompanies(companiesRes.data ?? []);
      })
      .catch(() => {
        if (!cancelled) {
          setContacts([]);
          setCompanies([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  /** New deals: default stage = first configured sales stage from Settings. */
  useEffect(() => {
    if (!open || deal || stagesLoading) return;
    setFormData((prev) => {
      if (prev.stage !== "New Lead" && prev.stage !== DEFAULT_DEAL_STAGES[0]) {
        return prev;
      }
      return { ...prev, stage: defaultStageName };
    });
  }, [open, deal, stagesLoading, defaultStageName]);

  useEffect(() => {
    if (open && deal) {
      setFormData({
        title: deal.title ?? "",
        stage: deal.stage || "New Lead",
        contact_ids: deal.contacts_associated?.length
          ? deal.contacts_associated
          : deal.contact_id
            ? [deal.contact_id]
            : [],
        company_id: deal.company_id ?? deal.companies_associated?.[0] ?? null,
        value: deal.value != null ? String(deal.value) : "",
        expected_close_date: deal.expected_close_date ?? "",
        description: deal.description ?? "",
      });
    } else if (open && !deal) {
      setFormData(initialFormState);
    }
  }, [open, deal]);

  const resetForm = () => {
    setFormData(initialFormState);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) resetForm();
    onOpenChange(next);
  };

  const saveDeal = async (payload: CreateDealInput) => {
    if (loading) return;
    setLoading(true);
    setLostDialogError(null);
    setWonDialogError(null);
    try {
      const saved = deal
        ? await dealsApi.update(deal.id, payload)
        : await dealsApi.create(payload);
      setPendingLostPayload(null);
      setPendingWonPayload(null);
      handleOpenChange(false);
      onSuccess(saved);
    } catch (err) {
      console.error("Failed to save deal:", err);
      const message = getApiErrorMessage(
        err,
        "Failed to save deal. Please try again.",
      );
      if (pendingLostPayload) {
        setLostDialogError(message);
      } else if (pendingWonPayload) {
        setWonDialogError(message);
      } else {
        alert(message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const primaryContactId = formData.contact_ids[0];
    const nextStage = formData.stage || "New Lead";
    const payload: CreateDealInput = {
      title: formData.title.trim() || "Deal",
      stage: nextStage,
      currency: defaultCurrency,
      contact_id: primaryContactId ?? undefined,
      company_id: formData.company_id ?? undefined,
      contacts_associated: formData.contact_ids,
      companies_associated: formData.company_id ? [formData.company_id] : [],
      value: formData.value ? Number(formData.value) : undefined,
      expected_close_date: formData.expected_close_date || undefined,
      description: formData.description.trim() || undefined,
    };

    const wasLost = deal ? isLostDealState(deal.stage, deal.status) : false;
    if (!wasLost && isLostDealStage(nextStage)) {
      setLostDialogError(null);
      setPendingLostPayload(payload);
      return;
    }

    if (
      needsScopeForWonTransition({
        previousStage: deal?.stage,
        previousStatus: deal?.status,
        nextStage,
        scopeOfWork: deal?.scope_of_work,
        projectId: deal?.project_id,
      })
    ) {
      setWonDialogError(null);
      setPendingWonPayload(payload);
      return;
    }

    await saveDeal(payload);
  };

  const toggleContact = (contactId: number) => {
    setFormData((prev) => {
      const exists = prev.contact_ids.includes(contactId);
      return {
        ...prev,
        contact_ids: exists
          ? prev.contact_ids.filter((id) => id !== contactId)
          : [...prev.contact_ids, contactId],
      };
    });
  };

  const setCompany = (companyId: number | null) => {
    setFormData((prev) => ({ ...prev, company_id: companyId }));
    setCompanyOpen(false);
  };

  const handleCreateContact = async () => {
    const first = newContact.first_name.trim();
    if (!first) {
      alert("First name is required.");
      return;
    }
    setCreateContactLoading(true);
    try {
      const payload: CreateContactInput = {
        first_name: first,
        last_name: newContact.last_name.trim() || undefined,
        email: newContact.email.trim() || undefined,
        mobile: newContact.mobile.trim() || undefined,
      };
      const created = await contactsApi.create(payload);
      setContacts((prev) => [created, ...prev]);
      setFormData((prev) => ({
        ...prev,
        contact_ids: prev.contact_ids.includes(created.id)
          ? prev.contact_ids
          : [...prev.contact_ids, created.id],
      }));
      setContactOpen(false);
      setNewContact({ first_name: "", last_name: "", email: "", mobile: "" });
      setCreateContactOpen(false);
    } catch (err) {
      console.error("Failed to create contact:", err);
      alert("Failed to create contact. Please try again.");
    } finally {
      setCreateContactLoading(false);
    }
  };

  const handleCreateCompany = async () => {
    const companyName = newCompany.company_name.trim();
    const contactName = newCompany.contact_name.trim();
    if (!companyName) {
      alert("Company name is required.");
      return;
    }
    setCreateCompanyLoading(true);
    try {
      const phone = newCompany.phone.trim();
      const payload: CreateCompanyInput = {
        name: contactName || companyName,
        company_name: companyName,
        ...(phone ? { phone } : {}),
      };
      const created = await companiesApi.create(payload);
      setCompanies((prev) => [created, ...prev]);
      setCompany(created.company_id);
      setNewCompany({ company_name: "", contact_name: "", phone: "" });
      setCreateCompanyOpen(false);
    } catch (err) {
      console.error("Failed to create company:", err);
      alert("Failed to create company. Please try again.");
    } finally {
      setCreateCompanyLoading(false);
    }
  };

  const selectedContacts = contacts.filter((c) =>
    formData.contact_ids.includes(c.id),
  );
  const selectedCompany = companies.find((c) => c.company_id === formData.company_id);

  return (
    <Sheet open={open} onOpenChange={handleOpenChange} container={container}>
      <SheetContent
        side="right"
        className="flex flex-col w-[33.333vw] min-w-[280px] max-w-[100vw] overflow-hidden"
      >
        <SheetHeader>
          <SheetTitle>{deal ? "Edit Deal" : "New Deal"}</SheetTitle>
          <SheetDescription>
            {deal ? "Update stage and associations." : "Add a deal with stage and contacts or companies."}
          </SheetDescription>
        </SheetHeader>

        <form
          id={DEAL_FORM_ID}
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 min-h-0 overflow-y-auto"
        >
          <div className="space-y-4 p-4">
            <div className="space-y-2">
              <Label>Deal name</Label>
              <Input
                placeholder="Enter deal name"
                value={formData.title}
                onChange={(e) => setFormData((prev) => ({ ...prev, title: e.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <Label>Contact</Label>
              <div className="flex gap-1">
                <Popover open={contactOpen} onOpenChange={setContactOpen}>
                  <PopoverTrigger asChild>
                    <Button type="button" variant="outline" className="flex-1 justify-between font-normal text-left">
                      {selectedContacts.length > 0
                        ? `${selectedContacts.length} contact${selectedContacts.length === 1 ? "" : "s"} selected`
                        : "Select contact(s)"}
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Search contacts..." />
                      <CommandList>
                        <CommandEmpty>No contact found.</CommandEmpty>
                        <CommandGroup>
                          {contacts.map((c) => {
                            const label = [c.first_name, c.last_name].filter(Boolean).join(" ") + (c.email ? ` ${c.email}` : "");
                            return (
                              <CommandItem
                                key={c.id}
                                value={label}
                                onSelect={() => toggleContact(c.id)}
                              >
                                <span className="mr-2">
                                  {formData.contact_ids.includes(c.id) ? "✓" : ""}
                                </span>
                                {[c.first_name, c.last_name].filter(Boolean).join(" ")}
                                {c.email ? ` (${c.email})` : ""}
                              </CommandItem>
                            );
                          })}
                        </CommandGroup>
                        <CommandGroup>
                          <CommandItem
                            onSelect={() => {
                              setContactOpen(false);
                              setCreateContactOpen(true);
                            }}
                            className="text-primary"
                          >
                            <Plus className="mr-2 h-4 w-4" />
                            Create new contact
                          </CommandItem>
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Create contact"
                  onClick={() => setCreateContactOpen(true)}
                >
                  <Plus className="h-4 w-4" />
                </Button>
                {formData.contact_ids.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Clear contacts"
                    onClick={() => setFormData((prev) => ({ ...prev, contact_ids: [] }))}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
              {selectedContacts.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {selectedContacts.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center gap-1 bg-blue-100 text-blue-800 px-2 py-1 rounded text-sm"
                    >
                      <span>
                        {[c.first_name, c.last_name].filter(Boolean).join(" ") || c.email || "Contact"}
                      </span>
                      <button
                        type="button"
                        className="ml-1 hover:text-blue-600"
                        onClick={() => toggleContact(c.id)}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label>Company</Label>
              <div className="flex gap-1">
                <Popover open={companyOpen} onOpenChange={setCompanyOpen}>
                  <PopoverTrigger asChild>
                    <Button type="button" variant="outline" className="flex-1 justify-between font-normal text-left">
                      {selectedCompany ? (selectedCompany.company_name || selectedCompany.name) : "Select company"}
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Search companies..." />
                      <CommandList>
                        <CommandEmpty>No company found.</CommandEmpty>
                        <CommandGroup>
                          {companies.map((c) => {
                            const label = [c.company_name, c.name].filter(Boolean).join(" ");
                            return (
                              <CommandItem key={c.company_id} value={label} onSelect={() => setCompany(c.company_id)}>
                                {c.company_name || c.name}
                              </CommandItem>
                            );
                          })}
                        </CommandGroup>
                        {canCreateCompany && (
                          <CommandGroup>
                            <CommandItem
                              onSelect={() => {
                                setCompanyOpen(false);
                                setCreateCompanyOpen(true);
                              }}
                              className="text-primary"
                            >
                              <Plus className="mr-2 h-4 w-4" />
                              Create new company
                            </CommandItem>
                          </CommandGroup>
                        )}
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                {canCreateCompany && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Create company"
                    onClick={() => setCreateCompanyOpen(true)}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                )}
                {formData.company_id && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Clear company"
                    onClick={() => setCompany(null)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                placeholder="Deal notes or description"
                value={formData.description}
                onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                rows={3}
                className="resize-none"
              />
            </div>

            <div className="space-y-2">
              <Label>Deal value</Label>
              <Input
                type="number"
                min={0}
                step="any"
                placeholder="0.00"
                value={formData.value}
                onChange={(e) => setFormData((prev) => ({ ...prev, value: e.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <Label>Closing date</Label>
              <Input
                type="date"
                value={formData.expected_close_date}
                onChange={(e) => setFormData((prev) => ({ ...prev, expected_close_date: e.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <Label>Stage</Label>
              <Select
                value={formData.stage}
                onValueChange={(value) => setFormData((prev) => ({ ...prev, stage: value }))}
                disabled={stagesLoading}
              >
                <SelectTrigger>
                  <SelectValue placeholder={stagesLoading ? "Loading stages…" : "Select stage"} />
                </SelectTrigger>
                <SelectContent>
                  {stageSelectOptions.map((stage) => (
                    <SelectItem key={stage} value={stage}>
                      {stage}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Dialog open={createContactOpen} onOpenChange={setCreateContactOpen}>
              <DialogContent className="sm:max-w-[400px]">
                <DialogHeader>
                  <DialogTitle>New contact</DialogTitle>
                  <DialogDescription>Add a contact. First name is required.</DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="new-contact-first">First name *</Label>
                    <Input
                      id="new-contact-first"
                      value={newContact.first_name}
                      onChange={(e) => setNewContact((p) => ({ ...p, first_name: e.target.value }))}
                      placeholder="First name"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="new-contact-last">Last name</Label>
                    <Input
                      id="new-contact-last"
                      value={newContact.last_name}
                      onChange={(e) => setNewContact((p) => ({ ...p, last_name: e.target.value }))}
                      placeholder="Last name"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="new-contact-email">Email</Label>
                    <Input
                      id="new-contact-email"
                      type="email"
                      value={newContact.email}
                      onChange={(e) => setNewContact((p) => ({ ...p, email: e.target.value }))}
                      placeholder="email@example.com"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="new-contact-mobile">Mobile number</Label>
                    <Input
                      id="new-contact-mobile"
                      type="tel"
                      value={newContact.mobile}
                      onChange={(e) => setNewContact((p) => ({ ...p, mobile: e.target.value }))}
                      placeholder="Mobile number"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setCreateContactOpen(false)} disabled={createContactLoading}>
                    Cancel
                  </Button>
                  <Button type="button" onClick={handleCreateContact} disabled={createContactLoading}>
                    {createContactLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Dialog open={createCompanyOpen} onOpenChange={setCreateCompanyOpen}>
              <DialogContent className="sm:max-w-[400px]">
                <DialogHeader>
                  <DialogTitle>New company</DialogTitle>
                  <DialogDescription>Add a company. Company name is required.</DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="new-company-company_name">Company name *</Label>
                    <Input
                      id="new-company-company_name"
                      value={newCompany.company_name}
                      onChange={(e) => setNewCompany((p) => ({ ...p, company_name: e.target.value }))}
                      placeholder="Company name"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="new-company-contact_name">Contact name</Label>
                    <Input
                      id="new-company-contact_name"
                      value={newCompany.contact_name}
                      onChange={(e) => setNewCompany((p) => ({ ...p, contact_name: e.target.value }))}
                      placeholder="Contact name"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="new-company-phone">Phone</Label>
                    <Input
                      id="new-company-phone"
                      type="tel"
                      value={newCompany.phone}
                      onChange={(e) => setNewCompany((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="Phone number"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setCreateCompanyOpen(false)} disabled={createCompanyLoading}>
                    Cancel
                  </Button>
                  <Button type="button" onClick={handleCreateCompany} disabled={createCompanyLoading}>
                    {createCompanyLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          <SheetFooter className="mt-auto border-t p-4 shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button type="submit" form={DEAL_FORM_ID} disabled={loading}>
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : deal ? (
                "Update"
              ) : (
                "Create Deal"
              )}
            </Button>
          </SheetFooter>
        </form>
        <LostReasonDialog
          open={Boolean(pendingLostPayload)}
          dealTitle={pendingLostPayload?.title}
          submitting={loading}
          error={lostDialogError}
          onCancel={() => {
            setPendingLostPayload(null);
            setLostDialogError(null);
          }}
          onConfirm={(trimmedReason) => {
            if (!pendingLostPayload) return;
            void saveDeal({ ...pendingLostPayload, lost_reason: trimmedReason });
          }}
        />
        <WonScopeDialog
          open={Boolean(pendingWonPayload)}
          dealTitle={pendingWonPayload?.title}
          submitting={loading}
          error={wonDialogError}
          onCancel={() => {
            setPendingWonPayload(null);
            setWonDialogError(null);
          }}
          onConfirm={(selectedScope) => {
            if (!pendingWonPayload) return;
            void saveDeal({
              ...pendingWonPayload,
              scope_of_work: selectedScope,
            });
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
