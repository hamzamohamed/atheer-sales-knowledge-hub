import { describe, expect, it } from "vitest";
import { resolvePermissions, ALL_PERMISSIONS } from "@/lib/auth/permissions";
import { buildStatement, depositInvoiceAmounts, invoiceStatusFor, manufacturingGate, splitVat } from "@/lib/finance/rules";

describe("permission resolution", () => {
  it("merges role, department and grants; DENY wins", () => {
    const p = resolvePermissions({
      rolePermissions: ["customers.read", "quotes.read"],
      departmentPermissions: ["measurements.read"],
      overrides: [{ permission: "pricing.viewCost", effect: "GRANT" }, { permission: "quotes.read", effect: "DENY" }],
    });
    expect([...p].sort()).toEqual(["customers.read", "measurements.read", "pricing.viewCost"]);
  });
  it("super admin gets everything except explicit denies", () => {
    const p = resolvePermissions({ rolePermissions: ["*"], departmentPermissions: [], overrides: [{ permission: "hr.viewSalary", effect: "DENY" }] });
    expect(p.has("finance.payment")).toBe(true);
    expect(p.has("hr.viewSalary")).toBe(false);
    expect(p.size).toBe(ALL_PERMISSIONS.length); // all - 1 denied + "*"
  });
});

describe("financial rules", () => {
  it("splits VAT-inclusive measurement fee", () => {
    expect(splitVat(150, 15, true)).toEqual({ subtotal: 130.43, vatAmount: 19.57, total: 150 });
    expect(splitVat(100, 15, false)).toEqual({ subtotal: 100, vatAmount: 15, total: 115 });
  });
  it("computes 70% deposit with measurement-fee credit", () => {
    expect(depositInvoiceAmounts({ contractTotal: 10000, vatPct: 15, depositPct: 70, measurementCredit: 150, policy: "CREDIT_AGAINST_DEPOSIT" }))
      .toEqual({ grossDeposit: 7000, credit: 150, subtotal: 5956.52, vatAmount: 893.48, total: 6850 });
    expect(depositInvoiceAmounts({ contractTotal: 10000, vatPct: 15, depositPct: 70, measurementCredit: 150, policy: "NON_REFUNDABLE" }).total).toBe(7000);
  });
  it("derives invoice status", () => {
    expect(invoiceStatusFor(100, 0)).toBe("ISSUED");
    expect(invoiceStatusFor(100, 40)).toBe("PARTIALLY_PAID");
    expect(invoiceStatusFor(100, 100)).toBe("PAID");
  });
  it("builds a running-balance statement", () => {
    const s = buildStatement([
      { date: new Date("2026-01-02"), type: "PAYMENT", ref: "PAY-1", description: "", debit: 0, credit: 150 },
      { date: new Date("2026-01-01"), type: "INVOICE", ref: "INV-1", description: "", debit: 150, credit: 0 },
      { date: new Date("2026-01-03"), type: "INVOICE", ref: "INV-2", description: "", debit: 6850, credit: 0 },
    ]);
    expect(s.rows.map((r) => r.balance)).toEqual([150, 0, 6850]);
    expect(s.balance).toBe(6850);
  });
  it("blocks manufacturing without design approval and deposit", () => {
    expect(manufacturingGate({ designApproved: false, contractTotal: 10000, depositPct: 70, paidTowardsProject: 0 }).reasons)
      .toEqual(["DESIGN_NOT_APPROVED", "DEPOSIT_NOT_PAID"]);
    expect(manufacturingGate({ designApproved: true, contractTotal: 10000, depositPct: 70, paidTowardsProject: 7000 }).allowed).toBe(true);
  });
});
