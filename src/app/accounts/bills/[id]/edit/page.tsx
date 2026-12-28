"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { BillForm } from "@/components/bill-form";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/contexts/page-title-context";
import { usePermission } from "@/hooks/use-permission";
import { billsApi, type Bill } from "@/lib/api";

export default function EditBillPage() {
  const params = useParams();
  const router = useRouter();
  const can = usePermission();
  const { setTitle } = usePageTitle();
  const [bill, setBill] = useState<Bill | null>(null);
  const [error, setError] = useState<string | null>(null);

  const id = typeof params.id === "string" ? parseInt(params.id, 10) : NaN;

  useEffect(() => {
    if (Number.isNaN(id)) {
      setError("Invalid bill ID");
      return;
    }
    billsApi
      .getById(id)
      .then((loaded) => {
        setBill(loaded);
        setTitle(`Edit ${loaded.bill_number}`);
      })
      .catch(() => setError("Failed to load bill"));
    return () => setTitle(null);
  }, [id, setTitle]);

  const blocked = error ??
    (bill && !can("bills.update")
      ? "You don't have permission to edit bills."
      : bill && bill.lock_state !== "draft"
      ? "Only draft bills can be edited. Open bills can only be voided."
      : null);

  if (blocked) {
    return (
      <PageShell className="space-y-4 bg-background text-foreground">
        <p className="text-sm text-muted-foreground">{blocked}</p>
        <Button variant="outline" asChild>
          <Link href={Number.isNaN(id) ? "/accounts/bills" : `/accounts/bills/${id}`}>Back to bill</Link>
        </Button>
      </PageShell>
    );
  }

  if (!bill) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <PageShell className="space-y-6 bg-background text-foreground">
      <BillForm
        bill={bill}
        cancelHref={`/accounts/bills/${bill.id}`}
        onSaved={(saved) => router.push(`/accounts/bills/${saved.id}`)}
      />
    </PageShell>
  );
}
