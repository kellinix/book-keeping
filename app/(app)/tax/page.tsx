"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
import { fetchAllTransactions } from "../../../lib/transactionQueries";
import {
  MTD_RULES,
  screenMtd,
  preparationPeriods,
  taxYearBounds,
} from "../../../lib/mtd-readiness";
import { ledgerTotals } from "../../../lib/bookkeeping";
export default function TaxPage() {
  const [receiptIds, setReceiptIds] = useState<Set<string>>(new Set());
  const [incomeSources, setIncomeSources] = useState<
    { id: string; name: string }[]
  >([]);
  const [sourceId, setSourceId] = useState("all");
  const [workType, setWorkType] = useState("sole_trader"),
    [returnYear, setReturnYear] = useState("2024-25"),
    [incomes, setIncomes] = useState([""]),
    [special, setSpecial] = useState(false),
    [required, setRequired] = useState(false);
  const [year, setYear] = useState(2026),
    [election, setElection] = useState<"calendar" | "tax_year">("tax_year"),
    [rows, setRows] = useState<any[]>([]),
    [error, setError] = useState(""),
    [loaded, setLoaded] = useState(false);
  useEffect(() => {
    (async () => {
      const user = (await supabase.auth.getUser()).data.user;
      if (!user) {
        setError("Sign in to see your readiness checks.");
        return;
      }
      setRows(await fetchAllTransactions(user.id));
      const { data: receiptRows } = await supabase
        .from("receipts")
        .select("transaction_id");
      setReceiptIds(new Set((receiptRows || []).map((r) => r.transaction_id)));
      const { data: sources } = await supabase
        .from("income_sources")
        .select("id,name")
        .eq("user_id", user.id);
      setIncomeSources(sources || []);
      const { data } = await supabase
        .from("businesses")
        .select("business_type")
        .eq("owner_id", user.id)
        .limit(1)
        .maybeSingle();
      if (data?.business_type) setWorkType(data.business_type);
      setLoaded(true);
    })().catch(() =>
      setError("Could not load records. No readiness status can be confirmed.")
    );
  }, []);
  const screening = screenMtd({
    workType,
    returnYear,
    incomes,
    needsVerification: special,
    alreadyRequired: required,
  });
  const bounds = taxYearBounds(year);
  const yearRows = useMemo(
    () =>
      rows.filter(
        (r) =>
          r.transaction_date >= bounds.start && r.transaction_date <= bounds.end
      ),
    [rows, bounds.start, bounds.end]
  );
  const totals = ledgerTotals(yearRows);
  const checks = {
    unassignedIncomeSource: yearRows.filter((r) => !r.income_source_id).length,
    receiptsToCheck: yearRows.filter(
      (r) => r.type === "expense" && !receiptIds.has(r.id)
    ).length,
    flaggedDuplicates: yearRows.filter((r) => r.duplicate_of_id).length,
    unapproved: yearRows.filter((r) => r.user_confirmed === false).length,
    uncategorised: yearRows.filter((r) => !r.category || r.category === "Other")
      .length,
    unreconciled: yearRows.filter((r) => !r.reconciled_at).length,
    foreignCurrency: yearRows.filter((r) => r.currency && r.currency !== "GBP")
      .length,
  };
  const periods = preparationPeriods(year, election);
  const [exportKind, setExportKind] = useState("transactions");
  async function download() {
    try {
      const token = (await supabase.auth.getSession()).data.session
        ?.access_token;
      const response = await fetch(
        `/api/reports/accountant?taxYear=${year}&kind=${exportKind}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error);
      }
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `voiceledger-${exportKind}-${year}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed");
    }
  }

  return (
    <div className="w-full min-w-0 space-y-6">
      <h1 className="text-2xl font-semibold text-slate-800">Tax &amp; MTD</h1>
      <section className="card border-amber-300">
        <h2 className="font-semibold">
          HMRC filing integration: In Development
        </h2>
        <p className="mt-2 text-sm">
          HMRC submission unavailable. These checks help organise records; they
          do not establish complete MTD compliance or calculate your final tax
          bill.
        </p>
        <Link
          href="/onboarding"
          className="mt-3 inline-block text-teal-800 underline"
        >
          Register interest in future filing
        </Link>
      </section>
      <section className="card space-y-4">
        <h2 className="text-xl font-semibold">
          When might Income Tax MTD apply?
        </h2>
        <p className="text-sm muted">
          Use gross self-employment and property income before expenses, across
          all relevant sources. Do not use dashboard profit.
        </p>
        <label className="block">
          Work type
          <select
            className="ml-3 rounded border p-2"
            value={workType}
            onChange={(e) => setWorkType(e.target.value)}
          >
            {["sole_trader", "freelancer", "landlord"].map(
              (t) => (
                <option key={t}>{t}</option>
              )
            )}
          </select>
        </label>
        <label className="block">
          Tax return year
          <select
            className="ml-3 rounded border p-2"
            value={returnYear}
            onChange={(e) => setReturnYear(e.target.value)}
          >
            {MTD_RULES.rollouts.map((r) => (
              <option key={r.returnYear}>{r.returnYear}</option>
            ))}
          </select>
        </label>
        {incomes.map((value, i) => (
          <label key={i} className="block">
            Gross qualifying income - source {i + 1}
            <input
              inputMode="decimal"
              className="ml-3 rounded border p-2"
              value={value}
              onChange={(e) =>
                setIncomes((prev) =>
                  prev.map((v, j) => (j === i ? e.target.value : v))
                )
              }
            />
          </label>
        ))}
        <button
          className="btn border"
          onClick={() => setIncomes([...incomes, ""])}
        >
          Add another income source
        </button>
        <label className="flex gap-3">
          <input
            type="checkbox"
            checked={special}
            onChange={(e) => setSpecial(e.target.checked)}
          />
          Exemptions, residence, jointly owned property or other circumstances
          need checking
        </label>
        <label className="flex gap-3">
          <input
            type="checkbox"
            checked={required}
            onChange={(e) => setRequired(e.target.checked)}
          />
          I already have an MTD obligation
        </label>
        <p role="status" className="rounded-xl bg-stone-100 p-4">
          {screening.message}
        </p>
        <a
          href={MTD_RULES.source}
          className="text-teal-800 underline"
          target="_blank"
          rel="noreferrer"
        >
          Verify with HMRC guidance and checker
        </a>
        <p className="text-xs muted">
          Rules version {MTD_RULES.version}. Screening inputs stay in this
          browser view.
        </p>
      </section>
      <section className="card space-y-4">
        <h2 className="text-xl font-semibold">Digital record checks</h2>
        <label>
          Tax year{" "}
          <select
            className="ml-3 rounded border p-2"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {[2026, 2027, 2028].map((y) => (
              <option key={y} value={y}>
                {y}-{y + 1}
              </option>
            ))}
          </select>
        </label>
        {error ? (
          <p role="alert">{error}</p>
        ) : !loaded ? (
          <p>Sign in / loading records...</p>
        ) : (
          <>
            <p className="font-semibold">Records need review</p>
            <p className="text-sm">
              No completeness claim can be made without bank or other source
              reconciliation and receipt checks.
            </p>
            <dl className="grid gap-3 sm:grid-cols-2">
              <dt>Recorded income (approved GBP)</dt>
              <dd>£{totals.totalIncome.toFixed(2)}</dd>
              <dt>Recorded expenses (approved GBP)</dt>
              <dd>£{totals.totalExpenses.toFixed(2)}</dd>
              {Object.entries(checks).map(([key, value]) => (
                <div key={key}>
                  {key}: {value}
                </div>
              ))}
            </dl>
            <label className="block">
              Accountant export
              <select
                className="ml-3 rounded border p-2"
                value={exportKind}
                onChange={(e) => setExportKind(e.target.value)}
              >
                {[
                  ["transactions", "Transaction CSV with source references"],
                  ["summary", "Income and expense summary"],
                  ["categories", "Category breakdown"],
                  ["reviews", "Unresolved review items"],
                  ["receipts", "Supporting receipt references"],
                ].map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={download} className="btn btn-accent">
              Export tax-year transaction records
            </button>
            <Link href="/reports" className="ml-4 text-teal-800 underline">
              Income, expense and category reports
            </Link>
          </>
        )}
      </section>
      {workType !== "limited_company" && (
        <section className="card space-y-4">
          <h2 className="text-xl font-semibold">
            Quarterly preparation - cumulative records
          </h2>
          <p className="text-sm">
            Each summary starts at the beginning of the selected reporting year.
            Quarterly updates are summaries, not tax returns. Sources must be
            assigned and reviewed separately before future submission.
          </p>
          <label>
            <span>Income source</span>
            <select
              className="ml-3 rounded border p-2"
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
            >
              <option value="all">All sources - preparation only</option>
              {incomeSources.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.name}
                </option>
              ))}
            </select>
            Reporting periods
            <select
              className="ml-3 rounded border p-2"
              value={election}
              onChange={(e) =>
                setElection(e.target.value as "calendar" | "tax_year")
              }
            >
              <option value="tax_year">Standard (6 April£5 April)</option>
              <option value="calendar">Calendar (1 April£31 March)</option>
            </select>
          </label>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th>Quarter</th>
                  <th>Cumulative dates</th>
                  <th>Deadline</th>
                  <th>GBP income</th>
                  <th>GBP expenses</th>
                </tr>
              </thead>
              <tbody>
                {periods.map((p) => {
                  const t = ledgerTotals(
                    rows.filter(
                      (r) =>
                        (sourceId === "all" ||
                          r.income_source_id === sourceId) &&
                        r.transaction_date >= p.start &&
                        r.transaction_date <= p.end
                    )
                  );
                  return (
                    <tr key={p.quarter} className="border-t">
                      <td className="py-3">{p.quarter}</td>
                      <td>
                        {p.start} to {p.end}
                      </td>
                      <td>{p.due}</td>
                      <td>£{t.totalIncome.toFixed(2)}</td>
                      <td>£{t.totalExpenses.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <a
            href="https://www.gov.uk/guidance/use-making-tax-digital-for-income-tax/send-quarterly-updates"
            className="text-teal-800 underline"
          >
            Official update-period and deadline guidance
          </a>
        </section>
      )}
    </div>
  );
}
