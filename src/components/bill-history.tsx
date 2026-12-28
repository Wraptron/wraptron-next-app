"use client";

import { useEffect, useState } from "react";
import { billsApi, type BillEvent, type BillEventType } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { History, Loader2 } from "lucide-react";

const EVENT_LABELS: Record<BillEventType, string> = {
  created: "Created",
  edited: "Edited",
  opened: "Opened",
  voided: "Voided",
  draft_deleted: "Draft deleted",
  deleted: "Deleted",
  attachment_added: "File attached",
  attachment_removed: "File removed",
};

const FIELD_LABELS: Record<string, string> = {
  vendor_id: "Vendor",
  vendor_name: "Vendor name",
  vendor_address: "Vendor address",
  vendor_gst: "Vendor GSTIN",
  vendor_state_code: "Vendor state",
  gst_treatment: "GST treatment",
  vendor_bill_number: "Vendor bill number",
  place_of_supply_code: "Place of supply",
  payment_terms: "Payment terms",
  bill_date: "Bill date",
  due_date: "Due date",
  subtotal: "Subtotal",
  cgst_total: "CGST",
  sgst_total: "SGST",
  igst_total: "IGST",
  round_off: "Round off",
  total: "Total",
  reverse_charge: "Reverse charge",
  items: "Line items",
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

function describe(event: BillEvent): string | null {
  const d = event.details ?? {};
  switch (event.event_type) {
    case "edited": {
      const changes = d.changes as Record<string, unknown> | undefined;
      const fields = Object.keys(changes ?? {}).map((f) => FIELD_LABELS[f] ?? f);
      return fields.length > 0 ? `Changed: ${fields.join(", ")}` : null;
    }
    case "voided":
      return typeof d.reason === "string" ? `Reason: ${d.reason}` : null;
    case "attachment_added":
    case "attachment_removed":
      return typeof d.file_name === "string" ? d.file_name : null;
    default:
      return null;
  }
}

export function BillHistory({ billId, refreshKey }: { billId: number; refreshKey?: unknown }) {
  const [events, setEvents] = useState<BillEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    billsApi
      .getEvents(billId)
      .then((res) => {
        if (!cancelled) setEvents(res.data);
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load history");
      });
    return () => {
      cancelled = true;
    };
  }, [billId, refreshKey]);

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
