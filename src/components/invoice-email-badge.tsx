import React from "react";
import { Badge } from "@/components/ui/badge";
import type { Invoice } from "@/lib/api";
import { invoiceLockState } from "@/lib/invoice-actions";

function formatShortDate(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value.includes("T") ? value : value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function InvoiceEmailBadge({
  invoice,
}: {
  invoice: Pick<
    Invoice,
    "imported_from_zoho" | "status" | "last_email_status" | "last_emailed_at" | "last_email_error"
  >;
}) {
  const lockState = invoiceLockState(invoice);
  if (lockState !== "sent") return null;

  if (invoice.last_email_status === "sent") {
    const when = formatShortDate(invoice.last_emailed_at);
    return (
      <Badge
        variant="outline"
        className="whitespace-nowrap border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
        title={when ? `Emailed on ${when}` : "Emailed"}
      >
        {when ? `Emailed ${when}` : "Emailed"}
      </Badge>
    );
  }

  if (invoice.last_email_status === "failed") {
    return (
      <Badge
        variant="destructive"
        className="whitespace-nowrap"
        title={invoice.last_email_error || "The last email attempt failed"}
      >
        Email failed
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className="whitespace-nowrap text-muted-foreground"
    >
      Not emailed
    </Badge>
  );
}
