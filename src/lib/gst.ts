/**
 * The one GST state-code list for every dropdown in the app.
 * The backend keeps its own copy in lib/gst.ts (wraptron-deno-backend),
 * pinned by lib/gst_test.ts; keep the two in sync.
 */

export interface GstState {
  code: string;
  name: string;
}

export const GST_STATES: readonly GstState[] = [
  { code: "01", name: "Jammu and Kashmir" },
  { code: "02", name: "Himachal Pradesh" },
  { code: "03", name: "Punjab" },
  { code: "04", name: "Chandigarh" },
  { code: "05", name: "Uttarakhand" },
  { code: "06", name: "Haryana" },
  { code: "07", name: "Delhi" },
  { code: "08", name: "Rajasthan" },
  { code: "09", name: "Uttar Pradesh" },
  { code: "10", name: "Bihar" },
  { code: "11", name: "Sikkim" },
  { code: "12", name: "Arunachal Pradesh" },
  { code: "13", name: "Nagaland" },
  { code: "14", name: "Manipur" },
  { code: "15", name: "Mizoram" },
  { code: "16", name: "Tripura" },
  { code: "17", name: "Meghalaya" },
  { code: "18", name: "Assam" },
  { code: "19", name: "West Bengal" },
  { code: "20", name: "Jharkhand" },
  { code: "21", name: "Odisha" },
  { code: "22", name: "Chhattisgarh" },
  { code: "23", name: "Madhya Pradesh" },
  { code: "24", name: "Gujarat" },
  { code: "26", name: "Dadra and Nagar Haveli and Daman and Diu" },
  { code: "27", name: "Maharashtra" },
  { code: "29", name: "Karnataka" },
  { code: "30", name: "Goa" },
  { code: "31", name: "Lakshadweep" },
  { code: "32", name: "Kerala" },
  { code: "33", name: "Tamil Nadu" },
  { code: "34", name: "Puducherry" },
  { code: "35", name: "Andaman and Nicobar Islands" },
  { code: "36", name: "Telangana" },
  { code: "37", name: "Andhra Pradesh" },
  { code: "38", name: "Ladakh" },
  { code: "97", name: "Other Territory" },
];

/** Place of supply for exports. Never a party's state code. */
export const EXPORT_PLACE_OF_SUPPLY: GstState = {
  code: "96",
  name: "Outside India (export)",
};

export const GST_TREATMENTS = ["registered", "unregistered", "sez", "export"] as const;
export type GstTreatment = (typeof GST_TREATMENTS)[number];

export const GST_TREATMENT_LABELS: Record<GstTreatment, string> = {
  registered: "Registered business",
  unregistered: "Unregistered / consumer",
  sez: "SEZ",
  export: "Export (outside India)",
};

const STATE_CODES = new Set(GST_STATES.map((s) => s.code));
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const GSTIN_CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function isGstTreatment(value: unknown): value is GstTreatment {
  return typeof value === "string" && (GST_TREATMENTS as readonly string[]).includes(value);
}

export function isStateCode(code: string): boolean {
  return STATE_CODES.has(code);
}

export function stateLabel(code: string | null | undefined): string {
  if (!code) return "";
  if (code === EXPORT_PLACE_OF_SUPPLY.code) {
    return `${EXPORT_PLACE_OF_SUPPLY.name} (${code})`;
  }
  const state = GST_STATES.find((s) => s.code === code);
  return state ? `${state.name} (${code})` : code;
}

export function requiresGstin(treatment: GstTreatment | null | undefined): boolean {
  return treatment === "registered" || treatment === "sez";
}

function gstinCheckDigit(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const value = GSTIN_CHARSET.indexOf(first14[i]);
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARSET[(36 - (sum % 36)) % 36];
}

/** Returns an error message, or null when the GSTIN is valid. */
export function gstinError(raw: string): string | null {
  const gstin = raw.trim().toUpperCase();
  if (gstin.length !== 15) return "GSTIN must be 15 characters";
  if (!GSTIN_PATTERN.test(gstin)) {
    return "GSTIN format is invalid (expected e.g. 33ABCDE1234F1Z5)";
  }
  if (!isStateCode(gstin.slice(0, 2))) {
    return `GSTIN starts with ${gstin.slice(0, 2)}, which is not a GST state code`;
  }
  if (gstinCheckDigit(gstin.slice(0, 14)) !== gstin[14]) {
    return "GSTIN check digit is wrong; please re-check the number";
  }
  return null;
}

/**
 * Client-side copy of the backend party rules. `gstinField` is the form
 * field that holds the GSTIN (`tax_id` for companies, `gstin` for customers).
 */
export function validatePartyGst(
  party: {
    gst_treatment: GstTreatment | null;
    state_code: string | null;
    gstin: string | null;
  },
  gstinField: string,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const { gst_treatment: treatment, state_code: stateCode } = party;
  const gstin = party.gstin?.trim().toUpperCase() || null;
  if (!treatment) return errors;

  if (treatment === "export") {
    if (stateCode) {
      errors.state_code = "Export parties are outside India; leave the state empty";
    }
    return errors;
  }
  if (!stateCode) errors.state_code = "State is required for this GST treatment";

  if (requiresGstin(treatment)) {
    if (!gstin) {
      errors[gstinField] = `GSTIN is required for ${treatment === "sez" ? "SEZ" : "registered"} parties`;
    } else {
      const formatError = gstinError(gstin);
      if (formatError) {
        errors[gstinField] = formatError;
      } else if (stateCode && gstin.slice(0, 2) !== stateCode) {
        errors[gstinField] = `GSTIN starts with ${gstin.slice(0, 2)} but the state code is ${stateCode}`;
      }
    }
  }
  return errors;
}

/** Client-side copy of the backend seller rules (invoice settings). */
export function validateSellerGst(settings: {
  seller_state_code: string | null;
  company_gst: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const stateCode = settings.seller_state_code;
  if (!stateCode) return errors;
  const gstin = settings.company_gst.trim().toUpperCase();
  if (!gstin) {
    errors.company_gst = "GSTIN is required";
    return errors;
  }
  const formatError = gstinError(gstin);
  if (formatError) {
    errors.company_gst = formatError;
  } else if (gstin.slice(0, 2) !== stateCode) {
    errors.company_gst = `GSTIN starts with ${gstin.slice(0, 2)} but the seller state code is ${stateCode}`;
  }
  return errors;
}

/** Client-side copy of the backend invoice snapshot rules. */
export function validateInvoiceGst(invoice: {
  gst_treatment: GstTreatment | null;
  place_of_supply_code: string | null;
  customer_gst: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const { gst_treatment: treatment, place_of_supply_code: pos } = invoice;
  if (!treatment) return errors;

  if (!pos) {
    errors.place_of_supply_code = "Place of supply is required";
  } else if (treatment === "export" && pos !== EXPORT_PLACE_OF_SUPPLY.code) {
    errors.place_of_supply_code = "Export invoices must use Outside India (96)";
  } else if (treatment !== "export" && pos === EXPORT_PLACE_OF_SUPPLY.code) {
    errors.place_of_supply_code = "Outside India (96) is only for export invoices";
  }

  if (requiresGstin(treatment)) {
    const gstin = invoice.customer_gst.trim();
    if (!gstin) {
      errors.customer_gst = "Customer GSTIN is required for registered and SEZ invoices";
    } else {
      const formatError = gstinError(gstin);
      if (formatError) errors.customer_gst = formatError;
    }
  }
  return errors;
}
