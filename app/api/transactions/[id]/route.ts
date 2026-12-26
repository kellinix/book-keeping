import { moneyPence, validDate } from "../../../../lib/bookkeeping";
import { NextResponse } from "next/server";
import { getUserIdFromAuthHeader } from "../../../../lib/auth";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { reconciliationKey } from "../../../../lib/reconciliation";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const id = params.id;
  const authHeader = req.headers.get('authorization');
  const user_id = await getUserIdFromAuthHeader(authHeader);
  if (!user_id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // Verify ownership or business membership before making changes (supabaseAdmin bypasses RLS)
  const { data: original, error: origErr } = await supabaseAdmin.from('transactions').select('*').eq('id', id).single();
  if (origErr || !original) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const allowed = original.user_id === user_id;
  if (!allowed) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  if (original.is_locked) return NextResponse.json({error: "This record is locked. An adjustment workflow is required."}, {status: 409});
  const body = await req.json();

  // General fields any authorised user (owner or business member) may edit
  const memberFields = [
    "transaction_date", "description", "merchant", "amount", "currency",
    "type", "category", "payment_method", "notes", "tags", "is_business", "entry_kind", "business_use_percent", "adjustment_reason",
    "tax_deductible", "confidence_score", "payment_source", "paid_by"
  ];

  // Financial-status fields only the transaction owner may write
  const ownerOnlyFields = [
    "director_reimbursable", "reimbursement_status",
    "reimbursed_amount", "reimbursed_date", "reimbursement_notes", "bank_account_id", "user_confirmed", "reconciled_at", "excluded_from_reports"
  ];

  const isOwner = original.user_id === user_id;
  const allowedFields = isOwner ? [...memberFields, ...ownerOnlyFields] : memberFields;
  const update: Record<string, unknown> = Object.fromEntries(Object.entries(body).filter(([key]) => allowedFields.includes(key)));
  if (update.amount !== undefined) {
    let pence: number;
    try { pence = moneyPence(update.amount); } catch { return NextResponse.json({error: "Invalid amount"}, {status: 400}); }
    const amount = pence / 100;
    if (!Number.isFinite(amount) || amount <= 0) return NextResponse.json({ error: "Amount must be positive" }, { status: 400 });
    update.amount = amount;
    update.amount_pence = pence;
  }
  if (update.transaction_date !== undefined && !validDate(update.transaction_date)) return NextResponse.json({error: "Invalid date"}, {status: 400});
  if (update.type !== undefined && !["income","expense"].includes(String(update.type))) return NextResponse.json({error: "Invalid transaction type"}, {status: 400});
  if (update.currency !== undefined && !/^[A-Z]{3}$/.test(String(update.currency))) return NextResponse.json({error: "Invalid currency"}, {status: 400});
  if (update.business_use_percent !== undefined && (!Number.isInteger(update.business_use_percent) || Number(update.business_use_percent) < 0 || Number(update.business_use_percent) > 100)) return NextResponse.json({error: "Business use must be between 0 and 100"}, {status: 400});
  if (update.reconciled_at !== undefined) update.reconciled_at = update.reconciled_at ? new Date().toISOString() : null;
  if (update.bank_account_id) {
    const { data: account } = await supabaseAdmin.from("bank_accounts").select("id").eq("id", String(update.bank_account_id)).eq("user_id", user_id).maybeSingle();
    if (!account) return NextResponse.json({ error: "Invalid account source" }, { status: 403 });
  }
  const next = { ...original, ...update };
  if (next.is_business === false) {
    update.tax_deductible = false;
    next.tax_deductible = false;
  }
  update.reconciliation_key = reconciliationKey(next);
  const { error, data } = await supabaseAdmin.from('transactions').update({ ...update, last_actor_id: user_id, updated_at: new Date().toISOString() }).eq('id', id).select();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const id = params.id;
  const authHeader = req.headers.get('authorization');
  const user_id = await getUserIdFromAuthHeader(authHeader);
  if (!user_id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data: original, error: origErr } = await supabaseAdmin.from('transactions').select('id,user_id,business_id,is_locked').eq('id', id).single();
  if (origErr || !original) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const allowed = original.user_id === user_id;
  if (!allowed) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  if (original.is_locked) return NextResponse.json({error: 'Locked records cannot be removed'}, {status: 409});
  const { error } = await supabaseAdmin.from('transactions').update({last_actor_id: user_id, excluded_from_reports: true, excluded_reason: 'user_correction', updated_at: new Date().toISOString()}).eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
