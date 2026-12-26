import { NextResponse } from "next/server";
import { getUserFromAuthHeader } from "../../../lib/auth";
import { ensureProfileForUser } from "../../../lib/profiles";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";
export async function GET(req: Request) {
  const user = await getUserFromAuthHeader(req.headers.get("authorization"));
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data, error } = await supabaseAdmin
    .from("workspace_preferences")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error)
    return NextResponse.json(
      {
        error:
          "Preferences are unavailable until the workspace migration is installed",
      },
      { status: 503 }
    );
  const { data: usage } = await supabaseAdmin
    .from("usage_counters")
    .select("feature,requests,month")
    .eq("user_id", user.id)
    .order("month", { ascending: false })
    .limit(20);
  return NextResponse.json({ preferences: data, usage: usage || [] });
}
export async function POST(req: Request) {
  const user = await getUserFromAuthHeader(req.headers.get("authorization"));
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    if (
      !["sole_trader", "freelancer", "landlord"].includes(
        body.work_type
      ) ||
      !["voice", "receipt", "spreadsheet", "manual", "bank"].includes(
        body.capture_method
      ) ||
      !["cash", "traditional", "unsure"].includes(body.bookkeeping_basis)
    )
      return NextResponse.json(
        { error: "Choose a work type, capture method and accounting basis" },
        { status: 400 }
      );
    await ensureProfileForUser(user);
    const { error } = await supabaseAdmin.rpc("save_workspace_setup", {
      p_user: user.id,
      p_values: {
        work_type: body.work_type,
        business_name: String(body.business_name || "").slice(0, 200),
        activity: String(body.activity || "").slice(0, 500),
        vat_registered:
          typeof body.vat_registered === "boolean" ? body.vat_registered : null,
        bookkeeping_basis: body.bookkeeping_basis,
        capture_method: body.capture_method,
        mtd_interest: body.mtd_interest === true,
      },
    });
    if (error) throw error;
    return NextResponse.json({ saved: true });
  } catch {
    return NextResponse.json(
      {
        error: "Could not save setup. Your existing records remain available.",
      },
      { status: 503 }
    );
  }
}
