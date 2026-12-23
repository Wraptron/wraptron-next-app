"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  EXPORT_PLACE_OF_SUPPLY,
  GST_STATES,
  GST_TREATMENTS,
  GST_TREATMENT_LABELS,
  type GstTreatment,
} from "@/lib/gst";

/** Radix Select items cannot use "", so "not set" needs its own value. */
const NONE = "__none__";

export function GstFieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={`${id}-error`} className="mt-1 text-sm text-destructive" role="alert">
      {message}
    </p>
  );
}

interface GstStateSelectProps {
  id: string;
  label: string;
  value: string | null;
  onChange: (code: string | null) => void;
  error?: string;
  disabled?: boolean;
  /** Adds "Outside India (export)" for place of supply. */
  includeExport?: boolean;
  /** Adds a "Not set" option that clears the value. */
  allowEmpty?: boolean;
  placeholder?: string;
  hint?: string;
}

export function GstStateSelect({
  id,
  label,
  value,
  onChange,
  error,
  disabled,
  includeExport,
  allowEmpty,
  placeholder = "Select state",
  hint,
}: GstStateSelectProps) {
  return (
    <div className="space-y-1.5">
      {label && <Label htmlFor={id}>{label}</Label>}
      <Select
        value={value ?? (allowEmpty ? NONE : "")}
        onValueChange={(v) => onChange(v === NONE ? null : v)}
        disabled={disabled}
      >
        <SelectTrigger
          id={id}
          className="w-full"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {allowEmpty && <SelectItem value={NONE}>Not set</SelectItem>}
          {includeExport && (
            <SelectItem value={EXPORT_PLACE_OF_SUPPLY.code}>
              {EXPORT_PLACE_OF_SUPPLY.name} ({EXPORT_PLACE_OF_SUPPLY.code})
            </SelectItem>
          )}
          {GST_STATES.map((s) => (
            <SelectItem key={s.code} value={s.code}>
              {s.name} ({s.code})
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {hint && !error && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      <GstFieldError id={id} message={error} />
    </div>
  );
}

interface GstTreatmentSelectProps {
  id: string;
  label?: string;
  value: GstTreatment | null;
  onChange: (treatment: GstTreatment | null) => void;
  error?: string;
  disabled?: boolean;
  allowEmpty?: boolean;
}

export function GstTreatmentSelect({
  id,
  label = "GST treatment",
  value,
  onChange,
  error,
  disabled,
  allowEmpty,
}: GstTreatmentSelectProps) {
  return (
    <div className="space-y-1.5">
      {label && <Label htmlFor={id}>{label}</Label>}
      <Select
        value={value ?? (allowEmpty ? NONE : "")}
        onValueChange={(v) => onChange(v === NONE ? null : (v as GstTreatment))}
        disabled={disabled}
      >
        <SelectTrigger
          id={id}
          className="w-full"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue placeholder="Select GST treatment" />
        </SelectTrigger>
        <SelectContent>
          {allowEmpty && <SelectItem value={NONE}>Not set</SelectItem>}
          {GST_TREATMENTS.map((t) => (
            <SelectItem key={t} value={t}>
              {GST_TREATMENT_LABELS[t]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <GstFieldError id={id} message={error} />
    </div>
  );
}

interface GstinInputProps {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

export function GstinInput({
  id,
  label = "GSTIN",
  value,
  onChange,
  error,
  required,
  disabled,
  placeholder = "33ABCDE1234F1Z5",
}: GstinInputProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {required ? " *" : ""}
      </Label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        placeholder={placeholder}
        maxLength={15}
        className="font-mono uppercase"
        disabled={disabled}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      <GstFieldError id={id} message={error} />
    </div>
  );
}
