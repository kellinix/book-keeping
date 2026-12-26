const assert = require("assert");
const { summarizeTransactions } = require("./load-ts")("lib/voiceledger.ts");
const rows = [
  { amount_pence: 1000, type: "income", user_confirmed: true },
  { amount_pence: 500, type: "expense", user_confirmed: false },
  { amount_pence: 200, type: "expense", user_confirmed: true },
  { amount_pence: 5000, type: "income", category: "Transfer" },
  { amount_pence: 99999, type: "income", is_business: false },
];
assert.equal(summarizeTransactions(rows).totalIncome, 10);
assert.equal(summarizeTransactions(rows).totalExpenses, 2);
assert.equal(summarizeTransactions(rows).estimatedProfit, 8);
assert.equal(
  summarizeTransactions(rows, { confirmedOnly: false }).totalExpenses,
  7
);
assert.equal(
  summarizeTransactions([{ amount: 99, amount_pence: 10, type: "income" }])
    .totalIncome,
  0.1
);
assert.equal(
  summarizeTransactions([
    { amount_pence: 100, type: "income", excluded_from_reports: true },
  ]).totalIncome,
  0
);
console.log("Actual approval filtering passed");
