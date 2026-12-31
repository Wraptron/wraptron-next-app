"use client";

import { useEffect, useState } from "react";
import { invoicesApi, type InvoiceEvent, type InvoiceEventType } from "@/lib/api";
import { formatMoney, paymentLabel } from "@/lib/payment-format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { History, Loader2 } from "lucide-react";

const EVENT_LABELS: Record<InvoiceEventType, string> = {
  created: "Created",
  converted_from_quote: "Created from quote",
  edited: "Edited",
  sent: "Issued",
  email_sent: "Email sent",
  email_failed: "Email failed",
  voided: "Voided",
  draft_deleted: "Draft deleted",
  deleted: "Deleted",
  payment_recorded: "Payment recorded",
  payment_voided: "Payment voided",
};

const FIELD_LABELS: Record<string, string> = {
  customer_name: "Customer",
  customer_address: "Address",
  customer_gst: "Customer GSTIN",
  gst_treatment: "GST treatment",
  place_of_supply: "Place of supply",
  place_of_supply_code: "Place of supply code",
  payment_terms: "Payment terms",
  invoice_date: "Invoice date",
  due_date: "Due date",
  terms_and_conditions: "Terms",
  status: "Status",
  project_id: "Project",
  subtotal: "Subtotal",
  cgst_total: "CGST",
  sgst_total: "SGST",
  igst_total: "IGST",
  round_off: "Round off",
  total: "Total",
  items: "Line items",
  company_id: "Company",
};

function formatWhen(value: string): string {
  const date = new Date(value.includes("T") ? value : value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function describe(event: InvoiceEvent): string | null {
  const d = event.details ?? {};
  switch (event.event_type) {
    case "edited": {
      const changes = d.changes as Record<string, unknown> | undefined;
      const fields = Object.keys(changes ?? {}).map((f) => FIELD_LABELS[f] ?? f);
      return fields.length > 0 ? `Changed: ${fields.join(", ")}` : null;
    }
    case "sent": {
      if (d.via === "issue") {
        const num = event.invoice_number ? ` as ${event.invoice_number}` : "";
        return d.assigned_number ? `Issued${num}` : "Issued";
      }
      if (d.via === "email" || d.via === "quote_email") {
        const to = typeof d.to === "string" ? ` to ${d.to}` : "";
        const resent = d.resend ? "Emailed again" : "Emailed";
        return `${resent}${to}${d.via === "quote_email" ? " from the quote" : ""}`;
      }
      return "Marked as issued";
    }
    case "email_sent": {
      const to = typeof d.to === "string" ? ` to ${d.to}` : "";
      const verb = d.resend ? "Resent" : "Sent";
      return `${verb}${to}`;
    }
    case "email_failed": {
      const to = typeof d.to === "string" ? ` to ${d.to}` : "";
      const reason = typeof d.reason === "string" ? `: ${d.reason}` : "";
      return `Failed sending${to}${reason}`;
    }
    case "voided":
      return typeof d.reason === "string" ? `Reason: ${d.reason}` : null;
    case "converted_from_quote":
      return typeof d.quote_number === "string" ? `From quote ${d.quote_number}` : null;
    case "payment_recorded":
    case "payment_voided": {
      const parts = [`${paymentLabel(Number(d.payment_id))}: ${formatMoney(d.applied_amount as string)} applied`];
      if (event.event_type === "payment_recorded" && d.tds_amount != null) {
        parts.push(`payment TDS ${formatMoney(d.tds_amount as string)}`);
      }
      if (event.event_type === "payment_voided" && typeof d.reason === "string") {
        parts.push(`reason: ${d.reason}`);
      }
      return parts.join("; ");
    }
    default:
      return null;
  }
}

export function InvoiceHistory({ invoiceId, refreshKey }: { invoiceId: number; refreshKey?: unknown }) {
  const [events, setEvents] = useState<InvoiceEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    invoicesApi
      .getEvents(invoiceId)
      .then((res) => {
        if (!cancelled) setEvents(res.data);
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load history");
      });
    return () => {
      cancelled = true;
    };
  }, [invoiceId, refreshKey]);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="h-4 w-4" />
          History
        </CardTitle>
      </CardHeader>
      <CardContent>
        {error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : events === null ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : events.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No recorded activity. Changes made before history was added are not shown.
          </p>
        ) : (
          <ol className="space-y-3">
            {events.map((event) => {
              const detail = describe(event);
              return (
                <li key={event.id} className="border-l-2 border-muted pl-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="text-sm font-medium">{EVENT_LABELS[event.event_type] ?? event.event_type}</span>
                    <time className="text-xs text-muted-foreground" dateTime={event.occurred_at}>
                      {formatWhen(event.occurred_at)}
                    </time>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {event.actor_name || event.actor_email || "System"}
                  </p>
                  {detail && <p className="mt-0.5 break-words text-sm">{detail}</p>}
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
