"use client";

import React, { useMemo, useState } from "react";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { cn } from "@/lib/utils";
import type { Contact } from "@/lib/api";

export interface ContactPickerProps {
  contacts: Contact[];
  value: number | null;
  onChange: (contactId: number | null) => void;
  fallbackLabel?: string | null;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  allowClear?: boolean;
  id?: string;
}

export function formatContactLabel(contact: Contact): string {
  const fullName = [contact.first_name, contact.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  return fullName || contact.email || "Unnamed contact";
}

/**
 * Reusable searchable single-select contact picker (Popover + Command),
 * matching the contact search UX introduced in company-form.tsx (WRAP-89).
 */
export function ContactPicker({
  contacts,
  value,
  onChange,
  fallbackLabel,
  placeholder = "Select contact...",
  searchPlaceholder = "Search contacts...",
  emptyText = "No matching contacts found.",
  disabled = false,
  allowClear = true,
  id,
}: ContactPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selectedContact = useMemo(
    () => (value != null ? contacts.find((c) => c.id === value) ?? null : null),
    [contacts, value],
  );

  const selectedLabel = selectedContact
    ? formatContactLabel(selectedContact)
    : value != null
      ? fallbackLabel?.trim() || "Selected contact"
      : null;

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((contact) => {
      const name = formatContactLabel(contact).toLowerCase();
      const email = (contact.email || "").toLowerCase();
      const phone = (contact.mobile || contact.phone || "").toLowerCase();
      return name.includes(q) || email.includes(q) || phone.includes(q);
    });
  }, [contacts, search]);

  return (
    <div className="flex w-full min-w-0 items-center gap-1.5">
      <Popover
        open={open && !disabled}
        onOpenChange={(next) => {
          if (disabled) return;
          setOpen(next);
          if (!next) setSearch("");
        }}
      >
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className={cn(
              "min-w-0 flex-1 justify-between font-normal",
              !selectedLabel && "text-muted-foreground",
            )}
          >
            <span className="truncate">{selectedLabel || placeholder}</span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="w-[--radix-popover-trigger-width] min-w-[240px] p-0"
          align="start"
        >
          <Command shouldFilter={false}>
            <CommandInput
              placeholder={searchPlaceholder}
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              <CommandEmpty>{emptyText}</CommandEmpty>
              <CommandGroup>
                {filteredContacts.map((contact) => {
                  const isSelected = value === contact.id;
                  const label = formatContactLabel(contact);
                  const subtitle =
                    contact.email || contact.mobile || contact.phone || "";
                  return (
                    <CommandItem
                      key={contact.id}
                      value={String(contact.id)}
                      onSelect={() => {
                        onChange(contact.id);
                        setOpen(false);
                        setSearch("");
                      }}
                    >
                      <Check
                        className={cn(
                          "mr-2 h-4 w-4 shrink-0",
                          isSelected ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate">{label}</span>
                        {subtitle ? (
                          <span className="truncate text-xs text-muted-foreground">
                            {subtitle}
                          </span>
                        ) : null}
                      </div>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {allowClear && !disabled && value != null ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9 shrink-0 text-muted-foreground hover:text-foreground"
          onClick={() => onChange(null)}
          aria-label="Clear selected contact"
        >
          <X className="h-4 w-4" />
        </Button>
      ) : null}
    </div>
  );
}
