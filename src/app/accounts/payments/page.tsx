"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageShell } from "@/components/page-shell";
import { usePageTitle } from "@/contexts/page-title-context";
import { usePermission } from "@/hooks/use-permission";
import {
  PAYMENT_METHODS,
  paymentsApi,
  type PaymentMethod,
  type PaymentsListParams,
  type PaymentsResponse,
} from "@/lib/api";
import { formatMoney, paymentLabel, paymentMethodLabel } from "@/lib/payment-format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, Plus, RefreshCw } from "lucide-react";

const PAGE_SIZE = 50;

export default function PaymentsReceivedPage() {
  const router = useRouter();
  const can = usePermission();
  const { setTitle } = usePageTitle();
  const [filters, setFilters] = useState<PaymentsListParams>({ status: "all" });
  const [customerInput, setCustomerInput] = useState("");
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<PaymentsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTitle("Payments received");
    return () => setTitle(null);
  }, [setTitle]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await paymentsApi.getAll({ ...filters, limit: PAGE_SIZE, offset }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load payments");
    } finally {
      setLoading(false);
    }
  }, [filters, offset]);

  useEffect(() => {
    load();
  }, [load]);

  const setFilter = (patch: PaymentsListParams) => {
    setOffset(0);
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const total = data?.total ?? 0;

  return (
    <PageShell fill className="bg-background text-foreground">
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Payments received</h1>
          <p className="mt-1 text-muted-foreground">
            {loading && !data ? "Loading…" : `${total} payment${total === 1 ? "" : "s"}`}
            {data ? ` · ${formatMoney(data.amount_total)} received · ${formatMoney(data.tds_total)} TDS` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => load()} disabled={loading} aria-label="Refresh payments">
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          {can("payments.create") && (
            <Button asChild size="sm">
              <Link href="/accounts/payments/new">
                <Plus className="mr-1 h-4 w-4" />
                Record payment
              </Link>
            </Button>
          )}
        </div>
      </div>

      <Card className="mb-4">
        <CardContent className="grid grid-cols-1 gap-3 pt-6 md:grid-cols-5">
          <div className="space-y-1.5">
            <Label htmlFor="payments-from">From</Label>
            <Input
              id="payments-from"
              type="date"
              value={filters.from ?? ""}
              onChange={(e) => setFilter({ from: e.target.value || undefined })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payments-to">To</Label>
            <Input
              id="payments-to"
              type="date"
              value={filters.to ?? ""}
              onChange={(e) => setFilter({ to: e.target.value || undefined })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payments-customer">Customer</Label>
            <Input
              id="payments-customer"
              value={customerInput}
              placeholder="Search name"
              onChange={(e) => setCustomerInput(e.target.value)}
              onBlur={() => setFilter({ customer: customerInput.trim() || undefined })}
              onKeyDown={(e) => {
                if (e.key === "Enter") setFilter({ customer: customerInput.trim() || undefined });
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Method</Label>
            <Select
              value={filters.method ?? "any"}
              onValueChange={(v) => setFilter({ method: v === "any" ? undefined : (v as PaymentMethod) })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any method</SelectItem>
                {PAYMENT_METHODS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select
              value={filters.status ?? "all"}
              onValueChange={(v) => setFilter({ status: v as PaymentsListParams["status"] })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="live">Recorded</SelectItem>
                <SelectItem value="void">Void</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          {loading && !data ? (
            <div className="flex justify-center p-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (data?.data.length ?? 0) === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">No payments found.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Payment</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Invoices</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead className="text-right">Received</TableHead>
                  <TableHead className="text-right">TDS</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data!.data.map((p) => (
                  <TableRow
                    key={p.id}
                    className={`cursor-pointer ${p.voided_at ? "text-muted-foreground" : ""}`}
                    onClick={() => router.push(`/accounts/payments/${p.id}`)}
                  >
                    <TableCell className="font-medium">
                      {paymentLabel(p.id)}
                      {p.voided_at && <Badge variant="outline" className="ml-2">Void</Badge>}
                    </TableCell>
                    <TableCell>{p.payment_date}</TableCell>
                    <TableCell>{p.customer_name}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {p.allocations.map((a) => a.invoice_number).join(", ")}
                    </TableCell>
                    <TableCell>
                      {paymentMethodLabel(p.method)}
                      {p.reference_number ? ` · ${p.reference_number}` : ""}
                    </TableCell>
                    <TableCell className={`text-right ${p.voided_at ? "line-through" : ""}`}>
                      {formatMoney(p.amount)}
                    </TableCell>
                    <TableCell className="text-right">{p.tds_amount == null ? "—" : formatMoney(p.tds_amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {total > PAGE_SIZE && (
        <div className="mt-4 flex items-center justify-end gap-2 text-sm">
          <span className="text-muted-foreground">
            {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}
          </span>
          <Button variant="outline" size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>
            Previous
          </Button>
          <Button variant="outline" size="sm" disabled={offset + PAGE_SIZE >= total} onClick={() => setOffset(offset + PAGE_SIZE)}>
            Next
          </Button>
        </div>
      )}
    </PageShell>
  );
}
