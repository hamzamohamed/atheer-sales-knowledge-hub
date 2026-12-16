/**
 * Pure financial business rules (no DB), shared by server actions and tests.
 */
import { round2 } from "@/lib/pricing/engine";

export type BusinessSettings = {
  measurementFee: number;
  depositPct: number;
  vatPct: number;
  /** How a paid measurement fee is treated once the customer confirms a project. */
  measurementFeePolicy: "CREDIT_AGAINST_DEPOSIT" | "NON_REFUNDABLE";
  /** Whether the measurement fee amount is VAT-inclusive. */
  measurementFeeIncludesVat: boolean;
  quoteValidityDays: number;
  /** Final (non-preliminary) quotations require a completed site measurement. */
  finalQuoteRequiresMeasurement: boolean;
};

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  measurementFee: 150,
  depositPct: 70,
  vatPct: 15,
  measurementFeePolicy: "CREDIT_AGAINST_DEPOSIT",
  measurementFeeIncludesVat: true,
  quoteValidityDays: 14,
  finalQuoteRequiresMeasurement: true,
};

/** Splits an amount into net + VAT given whether it already includes VAT. */
export function splitVat(amount: number, vatPct: number, inclusive: boolean) {
  if (inclusive) {
    const net = round2(amount / (1 + vatPct / 100));
    return { subtotal: net, vatAmount: round2(amount - net), total: round2(amount) };
  }
  const vat = round2(amount * (vatPct / 100));
  return { subtotal: round2(amount), vatAmount: vat, total: round2(amount + vat) };
}

/**
 * Deposit invoice for a confirmed project.
 * Deposit = depositPct × contract total (VAT-inclusive). If the policy credits paid
 * measurement fees, the (VAT-inclusive) credit is deducted from the amount due.
 */
export function depositInvoiceAmounts(opts: {
  contractTotal: number; // VAT-inclusive quotation total
  vatPct: number;
  depositPct: number;
  measurementCredit: number; // VAT-inclusive, already paid
  policy: BusinessSettings["measurementFeePolicy"];
}) {
  const gross = round2(opts.contractTotal * (opts.depositPct / 100));
  const credit = opts.policy === "CREDIT_AGAINST_DEPOSIT" ? Math.min(round2(opts.measurementCredit), gross) : 0;
  const due = round2(gross - credit);
  const split = splitVat(due, opts.vatPct, true);
  return { grossDeposit: gross, credit, ...split };
}

/** Invoice status from total and allocated payments. */
export function invoiceStatusFor(total: number, paid: number): "ISSUED" | "PARTIALLY_PAID" | "PAID" {
  if (paid <= 0) return "ISSUED";
  if (round2(paid) >= round2(total)) return "PAID";
  return "PARTIALLY_PAID";
}

export type StatementEntry = {
  date: Date; type: "INVOICE" | "PAYMENT" | "REFUND"; ref: string; description: string; debit: number; credit: number;
};

/** Customer account statement with running balance (positive = customer owes). */
export function buildStatement(entries: StatementEntry[]) {
  const sorted = [...entries].sort((a, b) => a.date.getTime() - b.date.getTime() || a.ref.localeCompare(b.ref));
  let balance = 0;
  const rows = sorted.map((e) => {
    balance = round2(balance + e.debit - e.credit);
    return { ...e, balance };
  });
  const totalDebit = round2(sorted.reduce((a, e) => a + e.debit, 0));
  const totalCredit = round2(sorted.reduce((a, e) => a + e.credit, 0));
  return { rows, totalDebit, totalCredit, balance: round2(totalDebit - totalCredit) };
}

/** Manufacturing release gate: design approved + required deposit collected. */
export function manufacturingGate(opts: { designApproved: boolean; contractTotal: number; depositPct: number; paidTowardsProject: number }) {
  const required = round2(opts.contractTotal * (opts.depositPct / 100));
  const reasons: string[] = [];
  if (!opts.designApproved) reasons.push("DESIGN_NOT_APPROVED");
  if (round2(opts.paidTowardsProject) < required) reasons.push("DEPOSIT_NOT_PAID");
  return { allowed: reasons.length === 0, reasons, requiredDeposit: required, paid: round2(opts.paidTowardsProject) };
}
