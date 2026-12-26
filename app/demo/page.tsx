"use client";
import Link from "next/link";
import { useState } from "react";
import { ledgerTotals } from "../../lib/bookkeeping";
const initial = [
  {
    description: "Weekly cleaning - customer payment",
    amount_pence: 25000,
    type: "income",
    currency: "GBP",
    category: "Revenue",
  },
  {
    description: "Website hosting",
    amount_pence: 2900,
    type: "expense",
    currency: "GBP",
    category: "Software",
  },
  {
    description: "Cleaning supplies",
    amount_pence: 3550,
    type: "expense",
    currency: "GBP",
    category: "Other",
  },
];
export default function Demo() {
  const [rows, setRows] = useState(initial),
    [approved, setApproved] = useState(false),
    [amount, setAmount] = useState("35.00");
  const t = ledgerTotals(rows);
  return (
    <main className="mx-auto max-w-4xl space-y-8 p-6 py-16">
      <Link href="/" className="text-teal-800 underline">
        VoiceLedger
      </Link>
      <p className="rounded-xl bg-amber-100 p-4 text-amber-900">
        Example business - illustrative data only. Nothing is saved to an
        account. Refresh to reset.
      </p>
      <h1 className="text-4xl font-semibold">A tidy week at Bright Cleaning</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["Money In", t.totalIncome],
          ["Money Out", t.totalExpenses],
          ["Estimated Profit", t.estimatedProfit],
        ].map(([l, v]) => (
          <div key={l} className="card">
            <h2>{l}</h2>
            <p className="mt-3 text-3xl">£{Number(v).toFixed(2)}</p>
          </div>
        ))}
      </div>
      <section className="card space-y-4">
        <h2 className="text-xl font-semibold">Try reviewing a voice draft</h2>
        <p>I spent £35 on petrol today.</p>
        <label className="block">
          Editable amount (GBP)
          <input
            className="ml-3 rounded border p-3"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <p>
          Suggested category: Travel. Business use and tax treatment need
          review.
        </p>
        <button
          disabled={
            approved || !/^\d+\.\d{2}$/.test(amount) || Number(amount) <= 0
          }
          className="btn btn-accent disabled:opacity-40"
          onClick={() => {
            const [pounds, pence] = amount.split(".");
            setRows([
              ...rows,
              {
                description: "Petrol - example approved draft",
                amount_pence: Number(pounds) * 100 + Number(pence),
                type: "expense",
                currency: "GBP",
                category: "Travel",
              },
            ]);
            setApproved(true);
          }}
        >
          {approved ? "Example approved" : "Approve example draft"}
        </button>
      </section>
      <section className="card">
        <h2 className="mb-4 font-semibold">Recent example records</h2>
        {rows.map((r, i) => (
          <div key={i} className="flex justify-between gap-4 border-t py-4">
            <span>{r.description}</span>
            <span>£{(r.amount_pence / 100).toFixed(2)}</span>
          </div>
        ))}
      </section>
      <Link href="/auth/register" className="btn btn-accent">
        Start your own books
      </Link>
    </main>
  );
}
