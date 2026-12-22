/**
 * GST tax calculation for domestic invoices (invoices.tax_calc_version = 1).
 *
 * This file exists twice and the copies must stay byte-identical:
 *   wraptron-deno-backend/lib/gst-tax.ts   (used when saving and printing)
 *   wraptron-next-app/src/lib/gst-tax.ts   (used for the builder preview)
 * lib/gst-tax_test.ts in the backend fails when they differ.
 *
 * Money is computed in integer paise with BigInt. Each line is rounded half
 * away from zero to the paisa; document totals are sums of rounded lines.
 * The grand total is not rounded to whole rupees.
 */

export const GST_TAX_CALC_VERSION = 1;
export const ALLOWED_GST_RATES: readonly number[] = [0, 5, 18, 40];

const EXPORT_PLACE_OF_SUPPLY = "96";

// BigInt() rather than literals: the frontend compiles to ES2017.
const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const QUANTITY_SCALE = BigInt(1000);
const RATE_SCALE = BigInt(10000);
const HALF_RATE_SCALE = BigInt(20000);

export const TAX_PENDING_SEND_MESSAGE =
  "This invoice can't be sent until its tax is calculated. Set the seller state and place of supply, then save the invoice again.";

export type SupplyType = "intra_state" | "inter_state";

export interface TaxLineInput {
  quantity: unknown;
  rate: unknown;
  gst_rate: unknown;
}

export interface TaxLine {
  quantity: number;
  rate: number;
  gst_rate: number;
  amount: number;
  cgst: number;
  sgst: number;
  /** null while tax is pending. */
  igst: number | null;
  line_total: number;
}

export interface TaxTotals {
  subtotal: number;
  cgst_total: number;
  sgst_total: number;
  /** null while tax is pending. */
  igst_total: number | null;
  /** Manual line applied after tax; null when there is none. */
  round_off: number | null;
  total: number;
}

export type InvoiceTaxResult =
  | ({ status: "calculated"; supply_type: SupplyType; lines: TaxLine[] } & TaxTotals)
  | ({
    status: "pending";
    reason: "seller_state_missing" | "place_of_supply_missing";
    message: string;
    lines: TaxLine[];
  } & TaxTotals)
  | { status: "blocked"; field: "gst_treatment"; message: string }
  | { status: "invalid"; errors: Record<string, string> };

export interface InvoiceTaxInput {
  seller_state_code: string | null | undefined;
  place_of_supply_code: string | null | undefined;
  gst_treatment: string | null | undefined;
  items: TaxLineInput[];
  /** Blank, null and 0 all mean no round-off line. */
  round_off?: unknown;
}

/** Round-offs above this (in rupees, either sign) get a warning in the builder. */
export const ROUND_OFF_WARNING_LIMIT = 1;

// numeric(14,2): at most 12 digits before the decimal point.
const MAX_MONEY_PAISE = BigInt("99999999999999");

/**
 * Parses a decimal into an integer scaled by 10^scale, rounding half away
 * from zero. Blank values count as 0; anything unparseable returns null.
 */
export function toScaled(value: unknown, scale: number): bigint | null {
  let text: string;
  if (value === null || value === undefined) return ZERO;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || Math.abs(value) >= 1e15) return null;
    text = value.toFixed(12);
  } else if (typeof value === "string") {
    text = value.trim();
    if (text === "") return ZERO;
  } else if (typeof value === "bigint") {
    text = value.toString();
  } else {
    return null;
  }
  const match = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(text);
  if (!match || (match[2] === "" && (match[3] ?? "") === "")) return null;
  const negative = match[1] === "-";
  const whole = match[2] || "0";
  const fraction = match[3] ?? "";
  let scaled = BigInt(whole + fraction.slice(0, scale).padEnd(scale, "0"));
  if ((fraction[scale] ?? "0") >= "5") scaled += ONE;
  return negative ? -scaled : scaled;
}

function divideRounded(numerator: bigint, denominator: bigint): bigint {
  const negative = numerator < ZERO;
  const magnitude = negative ? -numerator : numerator;
  const quotient = (magnitude * TWO + denominator) / (denominator * TWO);
  return negative ? -quotient : quotient;
}

function fromScaled(value: bigint, scale: number): number {
  return Number(value) / 10 ** scale;
}

/** Rounds a money value to the paisa, half away from zero. */
export function roundMoney(value: unknown): number {
  return fromScaled(toScaled(value, 2) ?? ZERO, 2);
}

/** "18", "2.5": a rate without trailing zeros. */
export function formatGstRate(rate: unknown): string {
  const basisPoints = toScaled(rate, 2) ?? ZERO;
  return String(fromScaled(basisPoints, 2));
}

export function isAllowedGstRate(rate: unknown): boolean {
  const basisPoints = toScaled(rate, 2);
  return basisPoints !== null &&
    ALLOWED_GST_RATES.some((allowed) => BigInt(allowed * 100) === basisPoints);
}

export function supplyTypeFor(
  sellerStateCode: string | null | undefined,
  placeOfSupplyCode: string | null | undefined,
): SupplyType | null {
  if (!sellerStateCode || !placeOfSupplyCode) return null;
  return sellerStateCode === placeOfSupplyCode ? "intra_state" : "inter_state";
}

/** Round-off in paise, null when there is none, or an error message. */
function parseRoundOff(value: unknown): bigint | null | string {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const tenThousandths = toScaled(value, 4);
  if (tenThousandths === null) return "Enter a valid round-off amount";
  if (tenThousandths % BigInt(100) !== ZERO) return "Round-off can have at most 2 decimals";
  const paise = tenThousandths / BigInt(100);
  if ((paise < ZERO ? -paise : paise) > MAX_MONEY_PAISE) return "Round-off is too large";
  return paise === ZERO ? null : paise;
}

/**
 * The round-off that brings a total to the nearest whole rupee; ₹x.50 rounds
 * away from zero. 1204.75 -> 0.25, 1204.49 -> -0.49.
 */
export function roundOffToNearestRupee(totalBeforeRoundOff: unknown): number {
  const paise = toScaled(totalBeforeRoundOff, 2) ?? ZERO;
  const hundred = BigInt(100);
  return fromScaled(divideRounded(paise, hundred) * hundred - paise, 2);
}

export function roundOffNeedsWarning(roundOff: unknown): boolean {
  const paise = toScaled(roundOff, 2);
  if (paise === null) return false;
  return (paise < ZERO ? -paise : paise) > BigInt(ROUND_OFF_WARNING_LIMIT * 100);
}

function rateError(rate: unknown): string {
  return `${formatGstRate(rate)}% is not a current GST rate. Since 22 Sep 2025 the rates are 0%, 5%, 18% and 40%; update the item's HSN/SAC code.`;
}

export function calculateInvoiceTax(input: InvoiceTaxInput): InvoiceTaxResult {
  if (
    input.gst_treatment === "sez" || input.gst_treatment === "export" ||
    input.place_of_supply_code === EXPORT_PLACE_OF_SUPPLY
  ) {
    return {
      status: "blocked",
      field: "gst_treatment",
      message: "SEZ and export invoices aren't supported yet.",
    };
  }

  const errors: Record<string, string> = {};
  const parsed = input.items.map((item, index) => {
    const quantity = toScaled(item.quantity, 3);
    const rate = toScaled(item.rate, 2);
    const gstRate = toScaled(item.gst_rate, 2);
    if (quantity === null) errors[`items.${index}.quantity`] = "Enter a valid quantity";
    if (rate === null) errors[`items.${index}.rate`] = "Enter a valid rate";
    if (gstRate === null || !isAllowedGstRate(item.gst_rate)) {
      errors[`items.${index}.gst_rate`] = gstRate === null
        ? "Enter a valid GST rate"
        : rateError(item.gst_rate);
    }
    return { quantity: quantity ?? ZERO, rate: rate ?? ZERO, gstRate: gstRate ?? ZERO };
  });
  const roundOff = parseRoundOff(input.round_off);
  if (typeof roundOff === "string") errors.round_off = roundOff;
  if (Object.keys(errors).length > 0) return { status: "invalid", errors };
  const roundOffPaise = typeof roundOff === "bigint" ? roundOff : null;

  const seller = input.seller_state_code || null;
  const place = input.place_of_supply_code || null;
  const supplyType = supplyTypeFor(seller, place);

  let subtotal = ZERO;
  let cgstTotal = ZERO;
  let sgstTotal = ZERO;
  let igstTotal = ZERO;
  const lines: TaxLine[] = parsed.map((line) => {
    const amount = divideRounded(line.quantity * line.rate, QUANTITY_SCALE);
    let cgst = ZERO;
    let sgst = ZERO;
    let igst = ZERO;
    if (supplyType === "intra_state") {
      cgst = divideRounded(amount * line.gstRate, HALF_RATE_SCALE);
      sgst = cgst;
    } else if (supplyType === "inter_state") {
      igst = divideRounded(amount * line.gstRate, RATE_SCALE);
    }
    subtotal += amount;
    cgstTotal += cgst;
    sgstTotal += sgst;
    igstTotal += igst;
    return {
      quantity: fromScaled(line.quantity, 3),
      rate: fromScaled(line.rate, 2),
      gst_rate: fromScaled(line.gstRate, 2),
      amount: fromScaled(amount, 2),
      cgst: fromScaled(cgst, 2),
      sgst: fromScaled(sgst, 2),
      igst: supplyType ? fromScaled(igst, 2) : null,
      line_total: fromScaled(amount + cgst + sgst + igst, 2),
    };
  });

  if (!supplyType) {
    if (roundOffPaise !== null) {
      return {
        status: "invalid",
        errors: { round_off: "Round-off can't be added until tax is calculated" },
      };
    }
    return {
      status: "pending",
      reason: seller ? "place_of_supply_missing" : "seller_state_missing",
      message: seller
        ? "Tax isn't calculated yet: choose a place of supply."
        : "Tax isn't calculated yet: set the seller state in Settings → Company Information.",
      lines,
      subtotal: fromScaled(subtotal, 2),
      cgst_total: 0,
      sgst_total: 0,
      igst_total: null,
      round_off: null,
      total: fromScaled(subtotal, 2),
    };
  }

  const total = subtotal + cgstTotal + sgstTotal + igstTotal + (roundOffPaise ?? ZERO);
  if (roundOffPaise !== null && total < ZERO) {
    return { status: "invalid", errors: { round_off: "Round-off can't make the total negative" } };
  }
  return {
    status: "calculated",
    supply_type: supplyType,
    lines,
    subtotal: fromScaled(subtotal, 2),
    cgst_total: fromScaled(cgstTotal, 2),
    sgst_total: fromScaled(sgstTotal, 2),
    igst_total: fromScaled(igstTotal, 2),
    round_off: roundOffPaise === null ? null : fromScaled(roundOffPaise, 2),
    total: fromScaled(total, 2),
  };
}

export interface TaxSummaryInputLine {
  gst_rate: unknown;
  cgst: unknown;
  sgst: unknown;
  igst: unknown;
}

export interface TaxSummaryRow {
  label: string;
  amount: number;
}

/**
 * Tax rows for a document summary, one per tax and rate, e.g. "CGST @ 9%".
 * Amounts are sums of the stored line amounts; 0% lines add no row.
 */
export function taxSummaryRows(
  supplyType: SupplyType,
  lines: TaxSummaryInputLine[],
): TaxSummaryRow[] {
  const byRate = new Map<bigint, { cgst: bigint; sgst: bigint; igst: bigint }>();
  for (const line of lines) {
    const rate = toScaled(line.gst_rate, 2) ?? ZERO;
    if (rate === ZERO) continue;
    const sums = byRate.get(rate) ?? { cgst: ZERO, sgst: ZERO, igst: ZERO };
    sums.cgst += toScaled(line.cgst, 2) ?? ZERO;
    sums.sgst += toScaled(line.sgst, 2) ?? ZERO;
    sums.igst += toScaled(line.igst, 2) ?? ZERO;
    byRate.set(rate, sums);
  }
  const rows: TaxSummaryRow[] = [];
  for (const rate of [...byRate.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
    const sums = byRate.get(rate)!;
    if (supplyType === "intra_state") {
      const half = formatGstRate(fromScaled(rate, 2) / 2);
      rows.push({ label: `CGST @ ${half}%`, amount: fromScaled(sums.cgst, 2) });
      rows.push({ label: `SGST @ ${half}%`, amount: fromScaled(sums.sgst, 2) });
    } else {
      rows.push({ label: `IGST @ ${formatGstRate(fromScaled(rate, 2))}%`, amount: fromScaled(sums.igst, 2) });
    }
  }
  return rows;
}
