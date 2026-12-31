// Batch 11 (design/batch-11-payments/api-contract.md §1): the deposit rule, the same shape everywhere —
// the booking form's default rule, a product's rule and the transfer form's rule.
// depositType "default" = use Form settings › Booking form › Online payment's default (booking products only;
// owner 31 Dec: the transfer form has its own rule and the server refuses "default" there).

export type DepositType = "default" | "none" | "fixed" | "percent";
export type PaymentRule = { depositType: DepositType; depositValue: number | null; allowFullPayment: boolean };

/** The rule as the page holds it (the value as typed). */
export type RuleDraft = { type: DepositType; value: string; full: boolean };

export const RULE_LIMITS = { fixed: [0.01, 10000], percent: [1, 100] } as const;

export const DEPOSIT_CHOICES: { value: DepositType; label: string }[] = [
  { value: "default", label: "Use the default" },
  { value: "none", label: "No deposit" },
  { value: "fixed", label: "Amount" },
  { value: "percent", label: "Percent" },
];

const money = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

export function ruleOf(raw: unknown, fallback: DepositType): PaymentRule {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<PaymentRule>;
  const type: DepositType = r.depositType && ["default", "none", "fixed", "percent"].includes(r.depositType) ? r.depositType : fallback;
  return { depositType: type, depositValue: typeof r.depositValue === "number" ? r.depositValue : null, allowFullPayment: r.allowFullPayment !== false };
}

export const ruleDraft = (r: PaymentRule): RuleDraft => ({ type: r.depositType, value: r.depositValue == null ? "" : money(r.depositValue), full: r.allowFullPayment });

/** The body part: the value and "full" only when the type uses them (else null / true, as the server stores). */
export function ruleBody(d: RuleDraft): PaymentRule {
  const uses = d.type === "fixed" || d.type === "percent";
  return { depositType: d.type, depositValue: uses ? Number(d.value.trim().replace(",", ".")) : null, allowFullPayment: uses ? d.full : true };
}

/** The parts that matter (a value typed under "No deposit" is not a change). */
export const ruleKey = (d: RuleDraft) => JSON.stringify(ruleBody({ ...d, value: d.value.trim() }));

/** A problem with the rule, or null (plain A1 English). */
export function ruleProblem(d: RuleDraft): string | null {
  const v = d.value.trim().replace(",", ".");
  if (d.type === "fixed") {
    const n = /^\d{1,5}(\.\d{1,2})?$/.test(v) ? Number(v) : NaN;
    if (!(n >= RULE_LIMITS.fixed[0] && n <= RULE_LIMITS.fixed[1])) return "Enter an amount from 0.01 to 10000 euros, 2 decimals at most.";
  }
  if (d.type === "percent") {
    const n = /^\d{1,3}$/.test(v) ? Number(v) : NaN;
    if (!(n >= RULE_LIMITS.percent[0] && n <= RULE_LIMITS.percent[1])) return "Enter a whole percent from 1 to 100.";
  }
  return null;
}

/** "30% now, or the full price" / "€20 now" / "No deposit". */
export function ruleText(r: Pick<PaymentRule, "depositType" | "depositValue" | "allowFullPayment">): string {
  if (r.depositType === "none") return "No deposit: the form ends with “Send request”";
  if (r.depositType === "default") return "The default rule";
  const now = r.depositType === "fixed" ? `€${money(r.depositValue ?? 0)} now` : `${r.depositValue ?? 0}% now`;
  return r.allowFullPayment ? `${now}, or the full price` : now;
}
