"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PageShell } from "@/components/page-shell";
import { usePageTitle } from "@/contexts/page-title-context";
import { usePermission } from "@/hooks/use-permission";
import { getApiFieldErrors, paymentsApi, type Payment, type PaymentEvent } from "@/lib/api";
import {
  formatMoney,
  MATCH_BASIS_LABELS,
  paymentLabel,
  paymentMethodLabel,
} from "@/lib/payment-format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ArrowLeft, Ban, History, Loader2 } from "lucide-react";

const VOID_REASON_MIN = 3;
const VOID_REASON_MAX = 500;

function formatWhen(value: string | null | undefined): string {
  if (!value) return "";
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

export default function PaymentDetailPage() {
  const params = useParams();
  const can = usePermission();
  const { setTitle } = usePageTitle();
  const id = typeof params.id === "string" ? parseInt(params.id, 10) : NaN;
  const [payment, setPayment] = useState<Payment | null>(null);
  const [events, setEvents] = useState<PaymentEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [voidError, setVoidError] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);

  useEffect(() => {
    if (Number.isNaN(id)) {
      setError("Invalid payment ID");
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([paymentsApi.getById(id), paymentsApi.getEvents(id)])
      .then(([p, e]) => {
        setPayment(p);
        setEvents(e.data);
      })
      .catch(() => setError("Failed to load payment"))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    setTitle(Number.isNaN(id) ? null : paymentLabel(id));
    return () => setTitle(null);
  }, [id, setTitle]);

  const trimmedReason = voidReason.trim();
  const reasonValid = trimmedReason.length >= VOID_REASON_MIN && trimmedReason.length <= VOID_REASON_MAX;

  const handleVoid = async () => {
    if (!payment || !reasonValid || voiding) return;
    setVoiding(true);
    setVoidError(null);
    try {
      const updated = await paymentsApi.void(payment.id, trimmedReason);
      setPayment(updated);
      setEvents((await paymentsApi.getEvents(payment.id)).data);
      setVoidOpen(false);
      setVoidReason("");
    } catch (e) {
      const fields = getApiFieldErrors(e);
      setVoidError(fields.reason || (e instanceof Error ? e.message : "Failed to void payment"));
    } finally {
      setVoiding(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !payment) {
    return (
      <PageShell className="bg-background text-foreground">
        <p className="mb-4 text-destructive">{error || "Payment not found"}</p>
        <Button asChild variant="outline">
          <Link href="/accounts/payments">Back to payments</Link>
        </Button>
      </PageShell>
    );
  }

  const isVoid = payment.voided_at != null;

  return (
    <PageShell className="space-y-6 bg-background text-foreground">
      <div>
        <Button asChild variant="ghost" className="mb-4">
          <Link href="/accounts/payments">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to payments
          </Link>
        </Button>
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              {paymentLabel(payment.id)}
              {isVoid && (
                <span className="rounded border border-destructive/40 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-destructive">
                  Void
                </span>
              )}
            </h1>
            <p className="mt-1 text-muted-foreground">
              {payment.company_id != null ? (
                <Link href={`/sales/companies/${payment.company_id}`} className="hover:underline">
                  {payment.customer_name}
                </Link>
              ) : (
                payment.customer_name
              )}
            </p>
          </div>
          {can("payments.void") && !isVoid && (
            <Button
              variant="outline"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => {
                setVoidError(null);
                setVoidOpen(true);
              }}
            >
              <Ban className="mr-2 h-4 w-4" />
              Void
            </Button>
          )}
        </div>
      </div>

      {isVoid && (
        <div className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          <p className="font-medium text-destructive">This payment is void and no longer settles any invoice.</p>
          {payment.void_reason && <p className="mt-1">Reason: {payment.void_reason}</p>}
          <p className="mt-1 text-muted-foreground">
            Voided{payment.voided_by_name ? ` by ${payment.voided_by_name}` : ""} on {formatWhen(payment.voided_at)}
          </p>
        </div>
      )}

      <Card>
        <CardContent className="grid grid-cols-2 gap-4 pt-6 text-sm md:grid-cols-4">
          <div>
            <p className="text-muted-foreground">Payment date</p>
            <p className="font-medium">{payment.payment_date}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Amount received</p>
            <p className="font-semibold">{formatMoney(payment.amount)}</p>
          </div>
          <div>
            <p className="text-muted-foreground">TDS deducted</p>
            <p className="font-medium">{payment.tds_amount == null ? "No" : formatMoney(payment.tds_amount)}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Settles</p>
            <p className="font-medium">{formatMoney(payment.settled_amount)}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Method</p>
            <p className="font-medium">{paymentMethodLabel(payment.method)}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Reference</p>
            <p className="font-medium">{payment.reference_number || "—"}</p>
          </div>
          <div className="col-span-2">
            <p className="text-muted-foreground">Recorded</p>
            <p className="font-medium">
              {payment.created_by_name ?? "—"} · {formatWhen(payment.created_at)}
            </p>
          </div>
          {payment.notes && (
            <div className="col-span-2 md:col-span-4">
              <p className="text-muted-foreground">Notes</p>
              <p className="whitespace-pre-wrap">{payment.notes}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Applied to</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice</TableHead>
                <TableHead>Matched by</TableHead>
                <TableHead className="text-right">Invoice total</TableHead>
                <TableHead className="text-right">Applied</TableHead>
                <TableHead className="text-right">Balance now</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payment.allocations.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>
                    <Link href={`/accounts/invoices/${a.invoice_id}`} className="font-mono font-medium hover:underline">
                      {a.invoice_number || "Draft"}
                    </Link>
                  </TableCell>
                  <TableCell>{MATCH_BASIS_LABELS[a.match_basis] ?? a.match_basis}</TableCell>
                  <TableCell className="text-right">{formatMoney(a.invoice_total)}</TableCell>
                  <TableCell className={`text-right ${isVoid ? "line-through" : ""}`}>{formatMoney(a.amount)}</TableCell>
                  <TableCell className="text-right">
                    {a.invoice_balance_due == null ? formatMoney(a.invoice_total) : formatMoney(a.invoice_balance_due)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4" />
            History
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-3">
            {events.map((event) => (
              <li key={event.id} className="border-l-2 border-muted pl-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-sm font-medium">{event.event_type === "voided" ? "Voided" : "Recorded"}</span>
                  <time className="text-xs text-muted-foreground" dateTime={event.occurred_at}>
                    {formatWhen(event.occurred_at)}
                  </time>
                </div>
                <p className="text-xs text-muted-foreground">{event.actor_name || event.actor_email || "System"}</p>
                {event.event_type === "voided" && typeof event.details.reason === "string" && (
                  <p className="mt-0.5 text-sm">Reason: {event.details.reason}</p>
                )}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <Dialog open={voidOpen} onOpenChange={(o) => !voiding && setVoidOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Void {paymentLabel(payment.id)}</DialogTitle>
            <DialogDescription>
              The payment stays on record but no longer settles its invoices; their balances go back up.
              Use this for bounced cheques or payments recorded by mistake. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="payment-void-reason">Reason</Label>
            <Textarea
              id="payment-void-reason"
              rows={3}
              maxLength={VOID_REASON_MAX}
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {VOID_REASON_MIN}–{VOID_REASON_MAX} characters ({trimmedReason.length})
            </p>
            {voidError && <p className="text-sm text-destructive">{voidError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVoidOpen(false)} disabled={voiding}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleVoid} disabled={voiding || !reasonValid}>
              {voiding ? "Voiding…" : "Void payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
