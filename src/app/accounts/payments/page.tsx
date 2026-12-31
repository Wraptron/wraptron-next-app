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
import { Loader2, Plus, RefreshCw, Search, X } from "lucide-react";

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
  const hasActiveFilters = Boolean(
    filters.from ||
      filters.to ||
      filters.customer ||
      filters.method ||
      (filters.status && filters.status !== "all"),
  );

  const clearFilters = () => {
    setCustomerInput("");
    setOffset(0);
    setFilters({ status: "all" });
  };

  return (
    <PageShell fill className="bg-background text-foreground">
      <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <h1 className="text-2xl font-bold">Payments received</h1>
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

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="payments-customer"
            aria-label="Search customer"
            className="pl-8"
            value={customerInput}
            placeholder="Search customer..."
            onChange={(e) => setCustomerInput(e.target.value)}
            onBlur={() => setFilter({ customer: customerInput.trim() || undefined })}
            onKeyDown={(e) => {
              if (e.key === "Enter") setFilter({ customer: customerInput.trim() || undefined });
            }}
          />
        </div>
        <Select
          value={filters.method ?? "any"}
          onValueChange={(v) => setFilter({ method: v === "any" ? undefined : (v as PaymentMethod) })}
        >
          <SelectTrigger className="w-[160px]" aria-label="Filter by method">
            <SelectValue placeholder="All methods" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="any">All methods</SelectItem>
            {PAYMENT_METHODS.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filters.status ?? "all"}
          onValueChange={(v) => setFilter({ status: v as PaymentsListParams["status"] })}
        >
          <SelectTrigger className="w-[130px]" aria-label="Filter by status">
            <SelectValue placeholder="All status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All status</SelectItem>
            <SelectItem value="live">Recorded</SelectItem>
            <SelectItem value="void">Void</SelectItem>
          </SelectContent>
        </Select>
        <Input
          id="payments-from"
          type="date"
          aria-label="From date"
          className="w-[148px]"
          value={filters.from ?? ""}
          onChange={(e) => setFilter({ from: e.target.value || undefined })}
        />
        <span className="text-xs text-muted-foreground">to</span>
        <Input
          id="payments-to"
          type="date"
          aria-label="To date"
          className="w-[148px]"
          value={filters.to ?? ""}
          onChange={(e) => setFilter({ to: e.target.value || undefined })}
        />
        {hasActiveFilters && (
          <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
            <X className="mr-1 h-4 w-4" />
            Clear
          </Button>
        )}
      </div>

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
                    <TableCell className="whitespace-nowrap tabular-nums">{p.payment_date}</TableCell>
                    <TableCell>{p.customer_name}</TableCell>
                    <TableCell className="font-mono text-xs whitespace-nowrap">
                      {p.allocations.map((a) => a.invoice_number || "Draft").join(", ")}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {paymentMethodLabel(p.method)}
                      {p.reference_number ? ` · ${p.reference_number}` : ""}
                    </TableCell>
                    <TableCell className={`whitespace-nowrap text-right tabular-nums ${p.voided_at ? "line-through" : ""}`}>
                      {formatMoney(p.amount)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums">{p.tds_amount == null ? "—" : formatMoney(p.tds_amount)}</TableCell>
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
