"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PageShell } from "@/components/page-shell";
import { PaymentForm } from "@/components/payment-form";
import { usePageTitle } from "@/contexts/page-title-context";
import { usePermission } from "@/hooks/use-permission";

function NewPaymentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const can = usePermission();
  const { setTitle } = usePageTitle();
  const invoiceParam = Number(searchParams.get("invoice"));
  const invoiceId = Number.isInteger(invoiceParam) && invoiceParam > 0 ? invoiceParam : undefined;

  useEffect(() => {
    setTitle("Record payment");
    return () => setTitle(null);
  }, [setTitle]);

  if (!can("payments.create")) {
    return (
      <PageShell className="bg-background text-foreground">
        <p className="text-sm text-muted-foreground">You don&apos;t have permission to record payments.</p>
      </PageShell>
    );
  }

  return (
    <PageShell className="space-y-6 bg-background text-foreground">
      <div>
        <h1 className="text-2xl font-bold">Record payment</h1>
        <p className="mt-1 text-muted-foreground">
          Money received against Wraptron invoices. Invoices imported from Zoho Books are paid in Zoho Books.
        </p>
      </div>
      <PaymentForm invoiceId={invoiceId} onSaved={(payment) => router.push(`/accounts/payments/${payment.id}`)} />
    </PageShell>
  );
}

export default function NewPaymentPage() {
  return (
    <Suspense>
      <NewPaymentContent />
    </Suspense>
  );
}
