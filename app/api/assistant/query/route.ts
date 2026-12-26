import { NextResponse } from "next/server";
import { getUserIdFromAuthHeader } from "../../../../lib/auth";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import {
  ledgerTotals,
  LedgerInput,
  recordPence,
  moneyPence,
} from "../../../../lib/bookkeeping";

// Financial answers use code only. Descriptions are never interpreted as instructions.
export async function POST(req: Request) {
  const userId = await getUserIdFromAuthHeader(
    req.headers.get("authorization")
  );
  if (!userId)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    if (
      typeof body.question !== "string" ||
      !body.question.trim() ||
      body.question.length > 1000
    )
      return NextResponse.json(
        { error: "Ask a question of up to 1,000 characters" },
        { status: 400 }
      );
    const question = body.question.toLowerCase();
    const now = new Date();
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/London",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
    const year = Number(today.slice(0, 4)),
      month = Number(today.slice(5, 7));
    const iso = (y: number, m: number, d: number) =>
      new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
    let start = iso(year, month, 1),
      end = iso(year, month + 1, 0);
    if (question.includes("last month")) {
      start = iso(year, month - 1, 1);
      end = iso(year, month, 0);
    } else if (question.includes("tax year")) {
      const y =
        (today.slice(5) >= "04-06" ? year : year - 1) -
        (question.includes("last tax year") ? 1 : 0);
      start = iso(y, 4, 6);
      end = iso(y + 1, 4, 5);
    } else if (question.includes("last year")) {
      start = iso(year - 1, 1, 1);
      end = iso(year - 1, 12, 31);
    } else if (
      question.includes("this year") ||
      question.includes("year to date")
    ) {
      start = iso(year, 1, 1);
      end = today;
    } else if (question.includes("quarter")) {
      const q =
        Math.floor((month - 1) / 3) * 3 +
        1 -
        (question.includes("last quarter") ? 3 : 0);
      start = iso(year, q, 1);
      end = iso(year, q + 3, 0);
    }
    if (/which months|months were|most profitable/.test(question)) {
      start = iso(year, month - 11, 1);
      end = today;
    }
    if (/increas|compar/.test(question)) {
      start = iso(year, month - 1, 1);
      end = today;
    }
    const period = { start, end };
    if (/tax|set aside/.test(question) && !question.includes("tax year"))
      return NextResponse.json({
        answer:
          "A reliable tax estimate needs your tax year, other income, residence, allowances, accounting basis and adjustments. Dashboard profit alone cannot determine your tax bill. Review Tax & MTD and speak to your accountant.",
        period,
        transactions: [],
      });
    if (
      !/income|earn|make|made|profit|spent|spend|expense|categor|fuel|software|hosting|loan|transfer|reimburs|owes? me|personal card/.test(
        question
      )
    )
      return NextResponse.json({
        answer:
          "I can show recorded income, expenses, profit, category totals and missing categories for this month, last month, this year or a tax year. Please ask one of those questions.",
        period,
        transactions: [],
      });
    const rows: Array<LedgerInput & Record<string, any>> = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabaseAdmin
        .from("transactions")
        .select(
          "id,transaction_date,amount,amount_pence,currency,type,category,description,merchant,is_business,user_confirmed,excluded_from_reports,tax_deductible,entry_kind,business_use_percent,payment_source,reimbursement_status,reimbursed_amount"
        )
        .eq("user_id", userId)
        .gte("transaction_date", start)
        .lte("transaction_date", end)
        .order("id")
        .range(from, from + 999);
      if (error) throw error;
      rows.push(...(data || []));
      if ((data || []).length < 1000) break;
      if (rows.length >= 50000)
        return NextResponse.json(
          {
            error:
              "This period is too large for an interactive answer. Use an accountant export.",
          },
          { status: 422 }
        );
    }
    let relevant = rows.filter(
      (r) =>
        r.is_business !== false &&
        r.user_confirmed !== false &&
        !r.excluded_from_reports
    );
    if (/missing|uncategor/.test(question))
      relevant = relevant.filter((r) => !r.category || r.category === "Other");
    else if (question.includes("software") || question.includes("hosting"))
      relevant = relevant.filter((r) => r.category === "Software");
    else if (question.includes("fuel"))
      relevant = relevant.filter(
        (r) =>
          r.category === "Travel" &&
          /fuel|petrol|diesel/.test(String(r.description).toLowerCase())
      );
    else if (question.includes("loan"))
      relevant = relevant.filter((r) => r.category === "Director Loan");
    else if (question.includes("transfer"))
      relevant = relevant.filter(
        (r) => r.category === "Transfer" || r.entry_kind === "transfer"
      );
    const currencies = [
      ...new Set(relevant.map((r) => r.currency || "GBP")),
    ].sort();
    const summaries = currencies.map((currency) => ({
      currency,
      ...ledgerTotals(relevant, currency),
    }));
    const money = (v: number, currency: string) =>
      new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(v);
    const lines = summaries.map(
      (s) =>
        `${s.currency}: Money In ${money(
          s.totalIncome,
          s.currency
        )}, Money Out ${money(
          s.totalExpenses,
          s.currency
        )}, business profit estimate ${money(s.estimatedProfit, s.currency)}.`
    );
    if (/reimburs|owes? me|personal card/.test(question)) {
      const payments = relevant.filter(
        (r) =>
          r.type === "expense" &&
          ["personal_account", "personal_credit_card"].includes(
            r.payment_source
          )
      );
      const answer = currencies
        .map((currency) => {
          const own = payments.filter(
            (r) => (r.currency || "GBP") === currency
          );
          const paid = own.reduce((sum, r) => sum + recordPence(r), 0n);
          const outstanding = own.reduce((sum, r) => {
            if (
              r.reimbursement_status === "reimbursed" ||
              r.reimbursement_status === "not_applicable"
            )
              return sum;
            const amount = recordPence(r),
              reimbursed = BigInt(moneyPence(r.reimbursed_amount || "0"));
            return sum + (amount > reimbursed ? amount - reimbursed : 0n);
          }, 0n);
          return `${currency}: paid personally ${money(
            Number(paid) / 100,
            currency
          )}; outstanding reimbursement ${money(
            Number(outstanding) / 100,
            currency
          )}.`;
        })
        .join(" ");
      return NextResponse.json({
        answer: `Based on approved business records from ${start} to ${end}: ${
          answer || "No personal-payment expenses found."
        } Check business allocation and reimbursement evidence before paying yourself.`,
        period,
        transactions: payments
          .slice(0, 50)
          .map((r) => ({
            ...r,
            date: r.transaction_date,
            amount: Number(recordPence(r)) / 100,
          })),
      });
    }
    const monthly = currencies.flatMap((currency) =>
      [...new Set(relevant.map((r) => String(r.transaction_date).slice(0, 7)))]
        .sort()
        .map((month) => ({
          currency,
          month,
          ...ledgerTotals(
            relevant.filter((r) =>
              String(r.transaction_date).startsWith(month)
            ),
            currency
          ),
        }))
    );
    const monthlyAnswer =
      /which months|months were|most profitable|increas|compar/.test(question)
        ? " Monthly records: " +
          monthly
            .map(
              (m) =>
                `${m.month} ${m.currency}: income ${money(
                  m.totalIncome,
                  m.currency
                )}, expenses ${money(
                  m.totalExpenses,
                  m.currency
                )}, profit ${money(m.estimatedProfit, m.currency)}`
            )
            .join("; ")
        : "";
    const breakdown = currencies
      .flatMap((currency) =>
        [...new Set(relevant.map((r) => r.category || "Other"))].map(
          (category) => ({
            currency,
            category,
            expenses: ledgerTotals(
              relevant.filter((r) => (r.category || "Other") === category),
              currency
            ).totalExpenses,
          })
        )
      )
      .sort(
        (a, b) =>
          a.currency.localeCompare(b.currency) || b.expenses - a.expenses
      );
    const categories = /categor|most|biggest/.test(question)
      ? " Category expenses: " +
        breakdown
          .slice(0, 10)
          .map((b) => `${b.category}: ${money(b.expenses, b.currency)}`)
          .join("; ")
      : "";
    return NextResponse.json({
      answer: `Based on approved business records from ${start} to ${end}: ${
        relevant.length
      } matching records. ${
        lines.join(" ") || "No matching approved records."
      }${categories}${monthlyAnswer} Transfers, loans, owner movements and personal records are excluded from profit. Currencies are kept separate. This is a bookkeeping estimate, not a tax calculation.`,
      facts:
        summaries.length === 1 && summaries[0].currency === "GBP"
          ? {
              ...summaries[0],
              net: summaries[0].estimatedProfit,
              transactionsCount: relevant.length,
              period,
            }
          : { transactionsCount: relevant.length, period },
      period,
      summaries,
      breakdown,
      monthly,
      dataSource: "Approved business ledger",
      assumptions: [
        "No currency conversion",
        "Whole-percentage business-use allocation rounded to nearest penny",
        "Default period: this month",
      ],
      transactions: relevant.slice(0, 50).map((r) => ({
        id: r.id,
        date: r.transaction_date,
        amount: Number(recordPence(r)) / 100,
        currency: r.currency,
        type: r.type,
        category: r.category,
        merchant: r.merchant,
        description: r.description,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not calculate an answer from your records" },
      { status: 500 }
    );
  }
}
