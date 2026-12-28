import { PAYMENT_METHODS, type PaymentMatchBasis } from "@/lib/api";

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMoney(value: string | number | null | undefined): string {
  const n = Number(value ?? 0);
  return inr.format(Number.isFinite(n) ? n : 0);
}

export function paymentMethodLabel(method: string): string {
  return PAYMENT_METHODS.find((m) => m.value === method)?.label ?? method;
}

export const MATCH_BASIS_LABELS: Record<PaymentMatchBasis, string> = {
  company: "Linked company",
  name: "Customer name",
  name_confirmed: "Customer name (confirmed)",
};

export function paymentLabel(id: number): string {
  return `Payment #${id}`;
}

/** Today in India, matching the server's future-date check. */
export function todayInIndia(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** "1234.5" style input to paise, or null when it isn't a valid amount. */
export function inputToPaise(value: string): number | null {
  const s = value.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(paise) ? paise : null;
}

export function paiseToInput(paise: number): string {
  return `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, "0")}`;
}

export function moneyToPaise(value: string | number | null | undefined): number {
  return Math.round(Number(value ?? 0) * 100);
}
