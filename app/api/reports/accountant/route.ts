import { NextResponse } from "next/server";
import { getUserIdFromAuthHeader } from "../../../../lib/auth";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { csvCell, ledgerTotals } from "../../../../lib/bookkeeping";
import { taxYearBounds } from "../../../../lib/mtd-readiness";
export async function GET(req: Request) {
  const userId = await getUserIdFromAuthHeader(
    req.headers.get("authorization")
  );
  if (!userId)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const params = new URL(req.url).searchParams,
    year = Number(params.get("taxYear")),
    kind = params.get("kind") || "transactions";
  if (
    !Number.isInteger(year) ||
    year < 2020 ||
    year > 2100 ||
    !["transactions", "summary", "categories", "reviews", "receipts"].includes(
      kind
    )
  )
    return NextResponse.json(
      { error: "Choose a valid tax year and report" },
      { status: 400 }
    );
  try {
    const bounds = taxYearBounds(year),
      rows: any[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabaseAdmin
        .from("transactions")
        .select("*")
        .eq("user_id", userId)
        .gte("transaction_date", bounds.start)
        .lte("transaction_date", bounds.end)
        .order("id")
        .range(from, from + 999);
      if (error) throw error;
      rows.push(...(data || []));
      if ((data || []).length < 1000) break;
      if (rows.length >= 50000)
        return NextResponse.json(
          { error: "Export exceeds 50,000 records. Request a smaller export." },
          { status: 422 }
        );
    }
    const currencies = [
      ...new Set(rows.map((r) => r.currency || "GBP")),
    ].sort();
    let columns: string[] = [],
      records: Record<string, any>[] = [];
    if (kind === "transactions" || kind === "reviews") {
      columns = [
        "id",
        "transaction_date",
        "description",
        "amount_pence",
        "currency",
        "type",
        "category",
        "entry_kind",
        "business_use_percent",
        "is_business",
        "user_confirmed",
        "excluded_from_reports",
        "reconciled_at",
        "source",
        "source_upload_id",
        "source_row_reference",
        "source_values",
        "adjustment_reason",
        "income_source_id",
      ];
      records =
        kind === "transactions"
          ? rows
          : rows.filter(
              (r) =>
                r.user_confirmed === false ||
                !r.category ||
                r.category === "Other" ||
                !r.reconciled_at ||
                r.currency !== "GBP"
            );
    } else if (kind === "summary") {
      columns = [
        "tax_year",
        "period_start",
        "period_end",
        "currency",
        "totalIncome",
        "totalExpenses",
        "estimatedProfit",
        "assumptions",
      ];
      records = currencies.map((currency) => ({
        tax_year: `${year}-${year + 1}`,
        period_start: bounds.start,
        period_end: bounds.end,
        currency,
        ...ledgerTotals(rows, currency),
        assumptions:
          "Approved business records only. Transfers and owner movements excluded. No FX conversion or tax adjustments. Not a filed return.",
      }));
    } else if (kind === "categories") {
      columns = [
        "currency",
        "category",
        "totalIncome",
        "totalExpenses",
        "estimatedProfit",
      ];
      records = currencies.flatMap((currency) =>
        [...new Set(rows.map((r) => r.category || "Other"))]
          .sort()
          .map((category) => ({
            currency,
            category,
            ...ledgerTotals(
              rows.filter((r) => (r.category || "Other") === category),
              currency
            ),
          }))
      );
    } else {
      columns = [
        "transaction_id",
        "receipt_id",
        "upload_id",
        "original_name",
        "storage_reference",
      ];
      const ids = new Set(rows.map((r) => r.id));
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabaseAdmin
          .from("receipts")
          .select("id,transaction_id,uploads!inner(id,name,key,user_id)")
          .eq("uploads.user_id", userId)
          .order("id")
          .range(from, from + 999);
        if (error) throw error;
        for (const receipt of data || [])
          if (ids.has(receipt.transaction_id)) {
            const upload: any = Array.isArray(receipt.uploads)
              ? receipt.uploads[0]
              : receipt.uploads;
            records.push({
              transaction_id: receipt.transaction_id,
              receipt_id: receipt.id,
              upload_id: upload?.id,
              original_name: upload?.name,
              storage_reference: upload?.key,
            });
          }
        if ((data || []).length < 1000) break;
      }
    }
    const csv = [
      columns.map(csvCell).join(","),
      ...records.map((r) =>
        columns
          .map((c) =>
            csvCell(
              typeof r[c] === "object" && r[c] !== null
                ? JSON.stringify(r[c])
                : r[c]
            )
          )
          .join(",")
      ),
    ].join("\r\n");
    return new Response("\uFEFF" + csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="voiceledger-${kind}-${year}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json(
      {
        error:
          "Could not produce a complete export. No partial report was generated.",
      },
      { status: 500 }
    );
  }
}
