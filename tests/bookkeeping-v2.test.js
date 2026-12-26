const assert = require("assert"),
  load = require("./load-ts");
const { moneyPence, ledgerTotals, validateImportRow, statementDate, csvCell } =
  load("lib/bookkeeping.ts");
assert.equal(moneyPence("0.29"), 29);
assert.equal(moneyPence("£1,234.56"), 123456);
assert.equal(moneyPence("-0.01"), -1);
for (const amount of [
  "1.999",
  "Infinity",
  "NaN",
  "1e3",
  "--2",
  "",
  "900719925474099999999",
])
  assert.throws(() => moneyPence(amount));
const r = (p, type, extra = {}) => ({
  amount_pence: p,
  type,
  currency: "GBP",
  user_confirmed: true,
  ...extra,
});
assert.equal(
  ledgerTotals(Array.from({ length: 1000 }, () => r(29, "income"))).totalIncome,
  290
);
assert.equal(
  ledgerTotals([r(100, "income"), r(10, "income"), r(20, "expense")])
    .estimatedProfit,
  0.9
);
assert.equal(
  ledgerTotals([
    r(50000, "income", { entry_kind: "owner_contribution" }),
    r(50000, "expense", { entry_kind: "owner_withdrawal" }),
    r(50000, "income", { category: "Transfer" }),
  ]).estimatedProfit,
  0
);
assert.equal(
  ledgerTotals([r(10000, "expense", { business_use_percent: 25 })])
    .totalExpenses,
  25
);
assert.equal(
  ledgerTotals([r(101, "expense", { business_use_percent: 50 })]).totalExpenses,
  0.51
);
assert.equal(
  ledgerTotals([
    r(1000, "expense"),
    r(200, "income", { entry_kind: "expense_refund" }),
  ]).totalExpenses,
  8
);
assert.equal(
  ledgerTotals([
    r(1000, "income"),
    r(200, "expense", { entry_kind: "income_refund" }),
  ]).totalIncome,
  8
);
assert.equal(
  ledgerTotals([r(200, "income", { currency: "USD" })]).totalIncome,
  0
);
assert.equal(
  ledgerTotals([r(200, "income", { currency: "USD" })], "USD").totalIncome,
  2
);
assert.equal(
  ledgerTotals([r(200, "income", { user_confirmed: false })]).totalIncome,
  0
);
assert.equal(statementDate("31/02/2026"), null);
assert.equal(statementDate("03/04/2026"), "2026-04-03");
assert.equal(statementDate(46200), "2026-06-27");
const sample = {
  Date: "09/10/2026",
  Description: "Hosting",
  Amount: "-29.00",
  Balance: "9999",
};
assert.equal(validateImportRow(sample).amountPence, 2900);
assert.equal(validateImportRow(sample).type, "expense");
assert.equal(
  validateImportRow({ ...sample, Amount: "", Debit: "20", Credit: "0" }).type,
  "expense"
);
assert.equal(
  validateImportRow({ ...sample, Amount: "", Debit: "0", Credit: "20" }).type,
  "income"
);
assert.throws(() =>
  validateImportRow({ ...sample, Debit: "20", Credit: "20" })
);
assert.throws(() => validateImportRow({ ...sample, Date: "2026-02-30" }));
assert.throws(() =>
  validateImportRow({
    Balance: "900",
    Date: "2026-10-09",
    Description: "Balance",
  })
);
assert.equal(csvCell("=SUM(A1)"), '"\'=SUM(A1)"');
const { screenMtd, preparationPeriods } = load("lib/mtd-readiness.ts");
for (const [year, threshold] of [
  ["2024-25", 50000],
  ["2025-26", 30000],
  ["2026-27", 20000],
]) {
  assert.equal(
    screenMtd({
      workType: "sole_trader",
      returnYear: year,
      incomes: [String(threshold)],
    }).status,
    "not_above_threshold"
  );
  assert.equal(
    screenMtd({
      workType: "sole_trader",
      returnYear: year,
      incomes: [String(threshold), "0.01"],
    }).status,
    "above_threshold"
  );
}
assert.equal(
  screenMtd({
    workType: "limited_company",
    returnYear: "2024-25",
    incomes: ["999999"],
  }).status,
  "outside_scope"
);
assert.equal(
  screenMtd({ workType: "landlord", returnYear: "2024-25", incomes: [""] })
    .status,
  "incomplete"
);
assert.equal(
  screenMtd({
    workType: "sole_trader",
    returnYear: "2024-25",
    incomes: ["60000"],
    needsVerification: true,
  }).status,
  "verify"
);
assert.equal(preparationPeriods(2026, "calendar")[0].start, "2026-04-01");
assert.equal(preparationPeriods(2026, "tax_year")[3].due, "2027-05-07");
console.log("Exact money, import and MTD screening tests passed");
