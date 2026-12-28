"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { PageShell } from "@/components/page-shell";
import { BillForm } from "@/components/bill-form";
import { usePageTitle } from "@/contexts/page-title-context";
import { usePermission } from "@/hooks/use-permission";

export default function NewBillPage() {
  const router = useRouter();
  const can = usePermission();
  const { setTitle } = usePageTitle();

  useEffect(() => {
    setTitle("New expense bill");
    return () => setTitle(null);
  }, [setTitle]);

  if (!can("bills.create")) {
    return (
      <PageShell className="bg-background text-foreground">
        <p className="text-sm text-muted-foreground">You don&apos;t have permission to create bills.</p>
      </PageShell>
    );
  }

  return (
    <PageShell className="space-y-6 bg-background text-foreground">
      <BillForm cancelHref="/accounts/bills" onSaved={(bill) => router.push(`/accounts/bills/${bill.id}`)} />
    </PageShell>
  );
}
