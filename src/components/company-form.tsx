"use client";

import React, { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Button } from "@/components/ui/button";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { companiesApi, contactsApi, dealsApi, getApiFieldErrors, type Company, type CreateCompanyInput, type Contact, type Deal } from "@/lib/api";
import { GstStateSelect, GstTreatmentSelect, GstinInput } from "@/components/gst-fields";
import { isGstTreatment, requiresGstin, validatePartyGst, type GstTreatment } from "@/lib/gst";

interface CompanyFormProps {
  company?: Company;
  onSuccess: () => void;
  onCancel: () => void;
}

const INDUSTRY_OPTIONS = [
  "Technology",
  "Healthcare",
  "Finance",
  "Retail",
  "Manufacturing",
  "Education",
  "Real Estate",
  "Consulting",
  "Other",
];

const COMPANY_SIZE_OPTIONS = [
  "1-10",
  "11-50",
  "51-200",
  "201-500",
  "501-1000",
  "1000+",
];

export function CompanyForm({ company, onSuccess, onCancel }: CompanyFormProps) {
  const [loading, setLoading] = useState(false);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const contactNameForForm = (record?: { name?: string; company_name?: string }) =>
    record?.name && record.name !== record.company_name ? record.name : "";

  const gstFromCompany = (record?: Company) => ({
    gst_treatment: isGstTreatment(record?.gst_treatment) ? record.gst_treatment : null,
    state_code: record?.state_code ?? null,
    tax_id: record?.tax_id ?? "",
  });

  const [formData, setFormData] = useState<CreateCompanyInput>({
    name: contactNameForForm(company),
    company_name: company?.company_name || "",
    email: company?.email || "",
    phone: company?.phone || "",
    website: company?.website || "",
    industry: company?.industry || "",
    company_size: company?.company_size || "",
    contacts_associated: company?.contacts_associated || [],
    deals_associated: company?.deals_associated || [],
    ...gstFromCompany(company),
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [contactsOpen, setContactsOpen] = useState(false);
  const [dealsOpen, setDealsOpen] = useState(false);
  const [contactSearch, setContactSearch] = useState("");
  const [dealSearch, setDealSearch] = useState("");

  useEffect(() => {
    if (company) {
      setFormData({
        name: contactNameForForm(company),
        company_name: company.company_name || "",
        email: company.email || "",
        phone: company.phone || "",
        website: company.website || "",
        industry: company.industry || "",
        company_size: company.company_size || "",
        contacts_associated: company.contacts_associated || [],
        deals_associated: company.deals_associated || [],
        ...gstFromCompany(company),
      });
      setFieldErrors({});
    }
  }, [company]);

  const treatment = (formData.gst_treatment ?? null) as GstTreatment | null;

  // Same order the backend uses when the company has no email.
  const fallbackContact = contacts
    .filter(
      (c) => formData.contacts_associated?.includes(c.id) && c.email?.trim(),
    )
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.id - b.id)[0];

  const setGst = (patch: Partial<CreateCompanyInput>) => {
    setFormData((prev) => {
      const next = { ...prev, ...patch };
      if (next.gst_treatment === "export") next.state_code = null;
      return next;
    });
    setFieldErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(patch)) delete next[key];
      if ("gst_treatment" in patch) {
        delete next.state_code;
        delete next.tax_id;
      }
      return next;
    });
  };

  useEffect(() => {
    const fetchOptions = async () => {
      const [contactsResult, dealsResult] = await Promise.allSettled([
        contactsApi.getAll({ limit: 1000 }),
        dealsApi.getAll({ limit: 1000 }),
      ]);
      if (contactsResult.status === "fulfilled") {
        setContacts(contactsResult.value.data ?? []);
      } else {
        console.error("Error fetching contacts:", contactsResult.reason);
      }
      if (dealsResult.status === "fulfilled") {
        setDeals(dealsResult.value.data ?? []);
      } else {
        console.error("Error fetching deals:", dealsResult.reason);
      }
    };
    void fetchOptions();
  }, []);

  const selectedContactIds = formData.contacts_associated || [];
  const selectedDealIds = formData.deals_associated || [];

  const filteredContacts = contacts.filter((contact) => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return true;
    const name = [contact.first_name, contact.last_name]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return name.includes(q);
  });

  const filteredDeals = deals.filter((deal) => {
    const q = dealSearch.trim().toLowerCase();
    if (!q) return true;
    return (deal.title || "").toLowerCase().includes(q);
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const gstErrors = validatePartyGst(
      {
        gst_treatment: treatment,
        state_code: formData.state_code ?? null,
        gstin: formData.tax_id ?? null,
      },
      "tax_id",
    );
    setFieldErrors(gstErrors);
    if (Object.keys(gstErrors).length > 0) return;

    setLoading(true);
    try {
      const companyName = (formData.company_name || "").trim();
      const contactName = (formData.name || "").trim();
      const dataToSend: CreateCompanyInput = {
        name: contactName || companyName || "Company",
        company_name: companyName || undefined,
        email: (formData.email ?? "").trim(),
        phone: formData.phone || undefined,
        website: formData.website || undefined,
        industry: formData.industry || undefined,
        company_size: formData.company_size || undefined,
        contacts_associated: formData.contacts_associated || [],
        deals_associated: formData.deals_associated || [],
        gst_treatment: treatment,
        state_code: formData.state_code ?? null,
        tax_id: (formData.tax_id ?? "").trim(),
      };
      
      // Remove undefined fields when creating (not updating)
      if (!company) {
        Object.keys(dataToSend).forEach(key => {
          if (dataToSend[key as keyof CreateCompanyInput] === undefined) {
            delete dataToSend[key as keyof CreateCompanyInput];
          }
        });
      }

      if (company) {
        await companiesApi.update(company.company_id, dataToSend);
      } else {
        await companiesApi.create(dataToSend);
      }
      onSuccess();
    } catch (error) {
      console.error("Error saving company:", error);
      const serverFieldErrors = getApiFieldErrors(error);
      if (Object.keys(serverFieldErrors).length > 0) {
        setFieldErrors(serverFieldErrors);
      } else {
        setFormError("Failed to save company. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <FormSection>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="company_name">Company Name *</Label>
        <Input
          id="company_name"
          value={formData.company_name || ""}
          onChange={(e) => setFormData({ ...formData, company_name: e.target.value })}
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="name">Contact Name</Label>
        <Input
          id="name"
          value={formData.name || ""}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
        />
      </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="company_email">Email</Label>
          <Input
            id="company_email"
            type="email"
            value={formData.email || ""}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            placeholder="billing@example.com"
          />
          <p className="text-xs text-muted-foreground">
            {(formData.email ?? "").trim()
              ? "Quotes and invoices are emailed here."
              : fallbackContact
                ? `Left blank, so quotes and invoices go to ${fallbackContact.email} (${[fallbackContact.first_name, fallbackContact.last_name].filter(Boolean).join(" ")}).`
                : "Left blank, so quotes and invoices go to an associated contact's email."}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="phone">Phone</Label>
          <Input
            id="phone"
            type="tel"
            value={formData.phone || ""}
            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="website">Website</Label>
          <Input
            id="website"
            type="url"
            value={formData.website || ""}
            onChange={(e) => setFormData({ ...formData, website: e.target.value })}
            placeholder="https://example.com"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="industry">Industry</Label>
          <Select
            value={formData.industry || ""}
            onValueChange={(value) => setFormData({ ...formData, industry: value })}
          >
            <SelectTrigger id="industry" className="w-full">
              <SelectValue placeholder="Select industry" />
            </SelectTrigger>
            <SelectContent>
              {INDUSTRY_OPTIONS.map((industry) => (
                <SelectItem key={industry} value={industry}>
                  {industry}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="company_size">Company Size</Label>
          <Select
            value={formData.company_size || ""}
            onValueChange={(value) => setFormData({ ...formData, company_size: value })}
          >
            <SelectTrigger id="company_size" className="w-full">
              <SelectValue placeholder="Select size" />
            </SelectTrigger>
            <SelectContent>
              {COMPANY_SIZE_OPTIONS.map((size) => (
                <SelectItem key={size} value={size}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      </FormSection>

      <FormSection
        title="GST details"
        description="Used to fill in place of supply and GST treatment on invoices."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <GstTreatmentSelect
            id="company_gst_treatment"
            value={treatment}
            onChange={(value) => setGst({ gst_treatment: value })}
            error={fieldErrors.gst_treatment}
            allowEmpty
          />
          <GstStateSelect
            id="company_state_code"
            label="State"
            value={formData.state_code ?? null}
            onChange={(code) => setGst({ state_code: code })}
            error={fieldErrors.state_code}
            disabled={treatment === "export"}
            allowEmpty
            hint={treatment === "export" ? "Export companies are outside India" : undefined}
          />
        </div>
        <GstinInput
          id="company_tax_id"
          label={requiresGstin(treatment) ? "GSTIN" : "GSTIN / Tax ID"}
          value={formData.tax_id ?? ""}
          onChange={(value) => setGst({ tax_id: value })}
          error={fieldErrors.tax_id}
          required={requiresGstin(treatment)}
          placeholder={treatment === "export" ? "Foreign tax ID (optional)" : "33ABCDE1234F1Z5"}
        />
      </FormSection>

      <FormSection title="Associations">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="contacts">Contacts Associated</Label>
        <Popover
          modal={true}
          open={contactsOpen}
          onOpenChange={(open) => {
            setContactsOpen(open);
            if (!open) setContactSearch("");
          }}
        >
          <PopoverTrigger asChild>
            <Button
              id="contacts"
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={contactsOpen}
              className="w-full justify-between font-normal text-left"
            >
              {selectedContactIds.length > 0
                ? `${selectedContactIds.length} contact${selectedContactIds.length === 1 ? "" : "s"} selected`
                : "Select contacts"}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="z-[60] w-[var(--radix-popover-trigger-width)] p-0" align="start">
            <Command shouldFilter={false}>
              <CommandInput
                placeholder="Search contacts..."
                value={contactSearch}
                onValueChange={setContactSearch}
              />
              <CommandList>
                {filteredContacts.length === 0 ? (
                  <CommandEmpty>No contact found.</CommandEmpty>
                ) : (
                  <CommandGroup>
                    {filteredContacts.map((contact) => {
                      const name = [contact.first_name, contact.last_name]
                        .filter(Boolean)
                        .join(" ");
                      const isSelected = selectedContactIds.includes(contact.id);
                      return (
                        <CommandItem
                          key={contact.id}
                          value={String(contact.id)}
                          onSelect={() => {
                            setFormData((prev) => {
                              const current = prev.contacts_associated || [];
                              const next = current.includes(contact.id)
                                ? current.filter((id) => id !== contact.id)
                                : [...current, contact.id];
                              return { ...prev, contacts_associated: next };
                            });
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4 shrink-0",
                              isSelected ? "opacity-100" : "opacity-0",
                            )}
                          />
                          <span className="truncate">
                            {name || `Contact #${contact.id}`}
                          </span>
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                )}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        {formData.contacts_associated && formData.contacts_associated.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {formData.contacts_associated.map((contactId) => {
              const contact = contacts.find((c) => c.id === contactId);
              return (
                <div
                  key={contactId}
                  className="flex items-center gap-1 bg-blue-100 text-blue-800 px-2 py-1 rounded text-sm"
                >
                  <span>
                    {contact?.first_name} {contact?.last_name || ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFormData({
                        ...formData,
                        contacts_associated: formData.contacts_associated?.filter(
                          (id) => id !== contactId
                        ),
                      });
                    }}
                    className="ml-1 hover:text-blue-600"
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="deals">Deals Associated</Label>
        <Popover
          modal={true}
          open={dealsOpen}
          onOpenChange={(open) => {
            setDealsOpen(open);
            if (!open) setDealSearch("");
          }}
        >
          <PopoverTrigger asChild>
            <Button
              id="deals"
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={dealsOpen}
              className="w-full justify-between font-normal text-left"
            >
              {selectedDealIds.length > 0
                ? `${selectedDealIds.length} deal${selectedDealIds.length === 1 ? "" : "s"} selected`
                : "Select deals"}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="z-[60] w-[var(--radix-popover-trigger-width)] p-0" align="start">
            <Command shouldFilter={false}>
              <CommandInput
                placeholder="Search deals..."
                value={dealSearch}
                onValueChange={setDealSearch}
              />
              <CommandList>
                {filteredDeals.length === 0 ? (
                  <CommandEmpty>No deal found.</CommandEmpty>
                ) : (
                  <CommandGroup>
                    {filteredDeals.map((deal) => {
                      const isSelected = selectedDealIds.includes(deal.id);
                      return (
                        <CommandItem
                          key={deal.id}
                          value={String(deal.id)}
                          onSelect={() => {
                            setFormData((prev) => {
                              const current = prev.deals_associated || [];
                              const next = current.includes(deal.id)
                                ? current.filter((id) => id !== deal.id)
                                : [...current, deal.id];
                              return { ...prev, deals_associated: next };
                            });
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4 shrink-0",
                              isSelected ? "opacity-100" : "opacity-0",
                            )}
                          />
                          <span className="truncate">{deal.title}</span>
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                )}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        {formData.deals_associated && formData.deals_associated.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {formData.deals_associated.map((dealId) => {
              const deal = deals.find((d) => d.id === dealId);
              return (
                <div
                  key={dealId}
                  className="flex items-center gap-1 bg-green-100 text-green-800 px-2 py-1 rounded text-sm"
                >
                  <span>{deal?.title}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFormData({
                        ...formData,
                        deals_associated: formData.deals_associated?.filter((id) => id !== dealId),
                      });
                    }}
                    className="ml-1 hover:text-green-600"
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
      </div>
      </FormSection>

      {/* Sticks to the bottom of the dialog's scroll area (DialogContent has p-6). */}
      <div className="sticky -bottom-6 z-10 -mx-6 -mb-6 flex items-center justify-end gap-2 border-t bg-background px-6 py-4">
        {(formError || Object.keys(fieldErrors).length > 0) && (
          <p className="mr-auto text-sm text-destructive" role="alert">
            {formError ?? "Please fix the highlighted GST fields."}
          </p>
        )}
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : company ? "Update" : "Create"}
        </Button>
      </div>
    </form>
  );
}

function FormSection({
  title,
  description,
  children,
}: {
  title?: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4">
      {title && (
        <div className="border-b pb-2">
          <h3 className="text-sm font-semibold">{title}</h3>
          {description && (
            <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
          )}
        </div>
      )}
      {children}
    </section>
  );
}
