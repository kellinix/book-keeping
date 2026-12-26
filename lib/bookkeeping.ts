// Exact integer minor units. Decimal values are parsed as text, never multiplied as floats.
export function moneyPence(value: unknown): number {
  const text = String(value ?? "")
    .trim()
    .replace(/^£/, "")
    .replace(/,/g, "");
  const match = text.match(/^(-?)(\d+)(?:\.(\d{1,2}))?$/);
  if (!match)
    throw new Error("Use a valid amount with at most two decimal places");
  const result =
    BigInt(match[2]) * 100n + BigInt((match[3] || "").padEnd(2, "0"));
  const signed = match[1] ? -result : result;
  if (
    signed > BigInt(Number.MAX_SAFE_INTEGER) ||
    signed < BigInt(Number.MIN_SAFE_INTEGER)
  )
    throw new Error("Amount is too large");
  return Number(signed);
}

export function validDate(value: unknown): boolean {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(`${value}T12:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export function statementDate(value: unknown): string | null {
  if (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value > 0 &&
    value < 100000
  ) {
    return new Date(Date.UTC(1899, 11, 30) + value * 86400000)
      .toISOString()
      .slice(0, 10);
  }
  const raw = String(value ?? "").trim();
  if (validDate(raw)) return raw;
  const m = raw.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
  const iso = m
    ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`
    : "";
  return validDate(iso) ? iso : null;
}

export type LedgerInput = {
  amount?: unknown;
  amount_pence?: number | string | null;
  type: string;
  category?: string | null;
  currency?: string | null;
  user_confirmed?: boolean;
  is_business?: boolean;
  excluded_from_reports?: boolean;
  tax_deductible?: boolean | null;
  business_use_percent?: number | string | null;
  entry_kind?: string | null;
};

export function recordPence(row: LedgerInput): bigint {
  if (row.amount_pence != null) {
    if (!/^\d+$/.test(String(row.amount_pence)))
      throw new Error("Invalid ledger amount");
    return BigInt(row.amount_pence);
  }
  return BigInt(Math.abs(moneyPence(row.amount)));
}

export function ledgerTotals(
  rows: LedgerInput[],
  currency = "GBP",
  confirmedOnly = true
) {
  let income = 0n,
    expenses = 0n,
    deductible = 0n;
  let excludedCurrencyCount = 0;
  let uncategorisedCount = 0;
  for (const row of rows) {
    if (
      row.excluded_from_reports ||
      row.is_business === false ||
      (confirmedOnly && row.user_confirmed === false)
    )
      continue;
    if ((row.currency || "GBP") !== currency) {
      excludedCurrencyCount++;
      continue;
    }
    if (
      [
        "transfer",
        "owner_contribution",
        "owner_withdrawal",
        "personal",
      ].includes(row.entry_kind || "") ||
      ["Transfer", "Director Loan"].includes(row.category || "")
    )
      continue;
    const percent =
      row.business_use_percent == null ? 100 : Number(row.business_use_percent);
    if (!Number.isInteger(percent) || percent < 0 || percent > 100)
      throw new Error("Business use must be a whole percentage from 0 to 100");
    const amount = (recordPence(row) * BigInt(percent) + 50n) / 100n;
    const refund =
      row.entry_kind === "expense_refund" || row.category === "Refund/Reversal";
    const incomeRefund = row.entry_kind === "income_refund";
    if (refund && row.type === "income") {
      expenses -= amount;
      if (row.tax_deductible) deductible -= amount;
    } else if (incomeRefund && row.type === "expense") income -= amount;
    else if (row.type === "income") income += amount;
    else if (row.type === "expense") {
      expenses += amount;
      if (row.tax_deductible) deductible += amount;
    }
    if (!row.category || row.category === "Other") uncategorisedCount++;
  }
  const display = (v: bigint) => {
    if (
      v > BigInt(Number.MAX_SAFE_INTEGER) ||
      v < BigInt(Number.MIN_SAFE_INTEGER)
    )
      throw new Error("Total is too large to display safely");
    return Number(v) / 100;
  };
  return {
    totalIncome: display(income),
    totalExpenses: display(expenses),
    estimatedProfit: display(income - expenses),
    deductibleExpenses: display(deductible),
    netAllowablePosition: display(income - deductible),
    uncategorisedCount,
    excludedCurrencyCount,
  };
}

export function validateImportRow(row: Record<string, unknown>) {
  const date = statementDate(row.Date);
  if (!date)
    throw new Error("Use a real date in DD/MM/YYYY or YYYY-MM-DD format");
  const description = String(
    row.Description || row.Merchant || row.Reference || ""
  ).trim();
  if (!description) throw new Error("Description is missing");
  const debit = moneyPence(row["Money Out"] || row.Debit || "0");
  const credit = moneyPence(row["Money In"] || row.Credit || "0");
  if (debit && credit)
    throw new Error("Both money in and money out are populated");
  const pence = credit
    ? Math.abs(credit)
    : debit
    ? -Math.abs(debit)
    : moneyPence(row.Amount);
  if (!pence) throw new Error("Amount must be non-zero");
  const currency = String(row.Currency || "GBP")
    .trim()
    .toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency))
    throw new Error("Currency must be a three-letter code");
  return {
    date,
    description,
    amountPence: Math.abs(pence),
    type: pence < 0 ? "expense" : "income",
    currency,
  };
}

export function csvCell(value: unknown) {
  const text = String(value ?? "");
  return `"${
    (/^[=+\-@\t\r]/.test(text) ? "'" : "") + text.replace(/"/g, '""')
  }"`;
}
