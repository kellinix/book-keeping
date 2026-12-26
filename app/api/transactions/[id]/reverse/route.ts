import { NextResponse } from "next/server";
import { getUserIdFromAuthHeader } from "../../../../../lib/auth";
import { supabaseAdmin } from "../../../../../lib/supabaseAdmin";
import { validDate } from "../../../../../lib/bookkeeping";
export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const userId = await getUserIdFromAuthHeader(
    req.headers.get("authorization")
  );
  if (!userId)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    if (
      body.approved !== true ||
      !validDate(body.date) ||
      typeof body.reason !== "string" ||
      !body.reason.trim() ||
      body.reason.length > 500
    )
      return NextResponse.json(
        { error: "Approve the reversal with a date and reason" },
        { status: 400 }
      );
    const { data, error } = await supabaseAdmin.rpc(
      "reverse_ledger_transaction",
      {
        p_id: params.id,
        p_user: userId,
        p_date: body.date,
        p_reason: body.reason.trim(),
      }
    );
    if (error)
      return NextResponse.json(
        {
          error:
            "Could not reverse this record. It may be locked, removed or unavailable.",
        },
        { status: 409 }
      );
    return NextResponse.json({ id: data, reversed: true });
  } catch {
    return NextResponse.json(
      { error: "Could not reverse this record" },
      { status: 500 }
    );
  }
}
