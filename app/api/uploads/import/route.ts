import { validateImportRow } from "../../../../lib/bookkeeping";
import { reserveUsage } from "../../../../lib/usage";
import { NextResponse } from "next/server";
import { getUserFromAuthHeader } from "../../../../lib/auth";
import { ensureProfileForUser } from "../../../../lib/profiles";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { normalizeCategory, parseMoney } from "../../../../lib/voiceledger";
import { reconciliationKey } from "../../../../lib/reconciliation";
import { trueLayerAccountRef } from "../../../../lib/truelayer";

function inferCategory(row: any, amount: number) {
  const rawCategory = String(row.Category ?? row.category ?? "").trim();
  const name = String(row.Name ?? row.Merchant ?? row.merchant ?? "").toLowerCase();
  const description = String(row.Description ?? row.description ?? "").toLowerCase();
  const notes = String(row["Notes and #tags"] ?? row.Notes ?? row.notes ?? "").toLowerCase();
  const type = String(row.Type ?? "").toLowerCase();

  if (amount > 0 && (notes.includes("loan") || description.includes("loan"))) return "Director Loan";
  if (type.includes("monzo-to-monzo") && rawCategory.toLowerCase() === "transfers") return "Director Loan";
  if (amount > 0 && (name.includes("github") || description.includes("github"))) return "Refund/Reversal";
  if (rawCategory.toLowerCase() === "transfers") return "Transfer";
  if (rawCategory.toLowerCase() === "bills" && (name.includes("github") || name.includes("openai") || name.includes("vercel"))) return "Software";
  if (rawCategory.toLowerCase() === "software") return "Software";

  return normalizeCategory(rawCategory);
}

export async function POST(req: Request) {
  const body = await req.json();
  const { rows, accountType, bankAccountId } = body || {};
  const isBusiness = body?.isBusiness !== false;
  if (!rows || !Array.isArray(rows) || rows.length > 1000 || !rows.length) return NextResponse.json({ error: "Invalid rows" }, { status: 400 });

  const authHeader = req.headers.get('authorization');
  const user = await getUserFromAuthHeader(authHeader);
  const user_id = user?.id ?? null;
  if (!user_id) return NextResponse.json({ error: 'Unauthorized: missing or invalid bearer token' }, { status: 401 });
  await ensureProfileForUser(user);

  let providerAccountRef: string | null = null;
  if (bankAccountId) {
    const { data: account } = await supabaseAdmin.from("bank_accounts").select("id,provider_account_id").eq("id", bankAccountId).eq("user_id", user_id).maybeSingle();
    if (!account) return NextResponse.json({ error: "Invalid account source" }, { status: 403 });
    providerAccountRef = trueLayerAccountRef(account.provider_account_id);
  }

  // Determine payment source from account type selection
  const validAccountTypes = ["business_account", "personal_account", "business_credit_card", "personal_credit_card"];
  const resolvedAccountType = validAccountTypes.includes(accountType) ? accountType : "business_account";
  const isPersonalAccount = resolvedAccountType === "personal_account" || resolvedAccountType === "personal_credit_card";

  if (body.approved !== true) return NextResponse.json({error: "Review and approve the selected rows first"}, {status: 400});
  const uploadId = body.uploadId || null;
  if (uploadId) {
    const {data: upload} = await supabaseAdmin.from("uploads").select("id").eq("id", uploadId).eq("user_id", user_id).maybeSingle();
    if (!upload) return NextResponse.json({error: "Invalid source upload"}, {status: 403});
  }
  const errors: {row: number; message: string}[] = [];
  const validated = rows.map((r: Record<string, unknown>, index: number) => {
    try { return validateImportRow(r); } catch(e) { errors.push({row: index + 1, message: e instanceof Error ? e.message : "Invalid row"}); return null; }
  });
  if (errors.length) return NextResponse.json({error: "Correct or deselect invalid rows before importing", errors}, {status: 400});
  const usageError = await reserveUsage(user_id, "import");
  if (usageError) return usageError;
  const mapped = rows.map((r: Record<string, any>, index: number) => {
    const checked = validated[index]!;
    const date = checked.date;
    const desc = checked.description;
    const amount = checked.amountPence / 100 * (checked.type === "expense" ? -1 : 1);
    const txType = checked.type;
    const directorReimbursable = isBusiness && isPersonalAccount && txType === "expense";

    const transaction = {
      amount: Math.abs(Number(amount)),
      amount_pence: checked.amountPence,
      source_upload_id: uploadId,
      source_row_reference: String(r.__source_row || index + 1),
      source_values: r.__source_values || r,
      category: inferCategory(r, amount),
      bank_account_id: bankAccountId || null,
      provider_account_ref: providerAccountRef,
      confidence_score: r.confidence_score ? Number(r.confidence_score) : null,
      currency: checked.currency,
      description: desc,
      is_business: isBusiness,
      tags: [],
      director_reimbursable: directorReimbursable,
      merchant: r.Merchant || r.merchant || r.Name || null,
      notes: r.Reference || r.reference || r["Notes and #tags"] || null,
      paid_by: isPersonalAccount ? "director" : "company",
      payment_source: resolvedAccountType,
      reimbursement_status: directorReimbursable ? "owed_to_director" : "not_applicable",
      source: "bank_upload",
      suggested_by_ai: false,
      tax_deductible: false,
      transaction_date: date,
      type: txType,
      user_confirmed: true,
      user_id,
      last_actor_id: user_id
    };
    return { ...transaction, reconciliation_key: reconciliationKey(transaction) };
  }).filter((tx: any) => tx.transaction_date && tx.description && tx.amount > 0);

  if (!mapped.length) return NextResponse.json({ error: "No valid rows to import" }, { status: 400 });

  const keys = mapped.map((tx: any) => tx.reconciliation_key).filter(Boolean);
  const { data: existing } = await supabaseAdmin
    .from("transactions")
    .select("reconciliation_key")
    .eq("user_id", user_id)
    .in("reconciliation_key", keys);
  // Never continue an import when duplicate checks failed.
  if (existing === null) return NextResponse.json({error: "Could not verify duplicates"}, {status: 503});

  const seen = new Set((existing ?? []).map((tx: any) => tx.reconciliation_key));
  const deduped = mapped.filter((tx: any) => {
    const key = tx.reconciliation_key;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (!deduped.length) return NextResponse.json({ imported: 0, skippedDuplicates: mapped.length, data: [] });

  const { data, error } = await supabaseAdmin.from("transactions").insert(deduped).select();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const directorExpenses = (data ?? []).filter((tx: any) => tx.director_reimbursable).length;
  return NextResponse.json({ imported: data?.length ?? 0, skippedDuplicates: mapped.length - deduped.length, directorExpenses, data });
}
