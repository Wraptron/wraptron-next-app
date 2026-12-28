"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { invoicesApi, type InvoicePaymentsResponse } from "@/lib/api";
import { formatMoney, paymentLabel, paymentMethodLabel } from "@/lib/payment-format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, Plus, Wallet } from "lucide-react";

/**
 * Balance and payment history of a Wraptron invoice. TDS is recorded per
 * payment, so it is shown on the payment rather than split per invoice.
 */
export function InvoicePayments({
  invoiceId,
  refreshKey,
  canRecord,
  onLoaded,
}: {
  invoiceId: number;
  refreshKey?: unknown;
  canRecord: boolean;
  onLoaded?: (summary: InvoicePaymentsResponse["summary"]) => void;
}) {
  const [data, setData] = useState<InvoicePaymentsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    invoicesApi
      .getPayments(invoiceId)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        onLoaded?.(res.summary);
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load payments");
      });
    return () => {
      cancelled = true;
    };
    // onLoaded is a callback from the parent; reloading on its identity would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceId, refreshKey]);

  const balance = Number(data?.summary.balance ?? 0);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Wallet className="h-4 w-4" />
          Payments
        </CardTitle>
        {canRecord && data && balance > 0 && (
          <Button asChild size="sm" variant="outline">
            <Link href={`/accounts/payments/new?invoice=${invoiceId}`}>
              <Plus className="mr-1 h-4 w-4" />
              Record payment
            </Link>
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : data === null ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : (
          <>
            <dl className="grid grid-cols-3 gap-4 text-sm">
              <div>
                <dt className="text-muted-foreground">Total</dt>
                <dd className="font-medium">{formatMoney(data.summary.total)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Settled (incl. TDS)</dt>
                <dd className="font-medium">{formatMoney(data.summary.settled)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Balance due</dt>
                <dd className="font-semibold">{formatMoney(data.summary.balance)}</dd>
              </div>
            </dl>
            {data.data.length === 0 ? (
              <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Payment</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead className="text-right">Applied here</TableHead>
                    <TableHead className="text-right">Payment TDS</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.data.map((row) => (
                    <TableRow key={row.allocation_id} className={row.voided_at ? "text-muted-foreground" : ""}>
                      <TableCell>
                        <Link href={`/accounts/payments/${row.payment_id}`} className="font-medium hover:underline">
                          {paymentLabel(row.payment_id)}
                        </Link>
                        {row.voided_at && (
                          <Badge variant="outline" className="ml-2">
                            Void
                          </Badge>
                        )}
                        {row.invoice_count > 1 && (
                          <span className="ml-2 text-xs text-muted-foreground">
                            split across {row.invoice_count} invoices
                          </span>
                        )}
                      </TableCell>
                      <TableCell>{row.payment_date}</TableCell>
                      <TableCell>
                        {paymentMethodLabel(row.method)}
                        {row.reference_number ? ` · ${row.reference_number}` : ""}
                      </TableCell>
                      <TableCell className={`text-right ${row.voided_at ? "line-through" : ""}`}>
                        {formatMoney(row.applied_amount)}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.tds_amount == null ? "—" : formatMoney(row.tds_amount)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
