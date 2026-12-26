import { NextResponse } from "next/server";
import { supabaseAdmin } from "./supabaseAdmin";
import { moneyPence } from "./bookkeeping";

/** Atomic reservations charge attempts, including provider failures, to bound costs. Fail closed. */
export async function reserveUsage(
  userId: string,
  feature: "voice" | "extraction" | "ocr" | "categorize" | "import"
) {
  const { data, error } = await supabaseAdmin.rpc("reserve_usage", {
    p_user_id: userId,
    p_feature: feature,
  });
  if (error)
    return NextResponse.json(
      { error: "Usage controls are unavailable. Please contact support." },
      { status: 503 }
    );
  if (data !== true)
    return NextResponse.json(
      {
        error:
          "Usage limit reached. Wait a minute or check your monthly allowance in Settings.",
      },
      { status: 429 }
    );
  return null;
}

/** Provider-reported measurements only. Unknown duration/prices stay null, never zero. */
export async function recordProviderUsage(
  userId: string,
  feature: string,
  usage: { total_tokens?: number; seconds?: number } | null | undefined
) {
  const tokens = Number.isSafeInteger(usage?.total_tokens)
    ? usage!.total_tokens
    : null;
  const seconds =
    typeof usage?.seconds === "number" &&
    Number.isFinite(usage.seconds) &&
    usage.seconds >= 0
      ? usage.seconds
      : null;
  let cost: string | null = null;
  const rate =
    process.env[`AI_${feature.toUpperCase()}_GBP_PER_MILLION_TOKENS`];
  if (tokens != null && rate) {
    try {
      const ratePence = moneyPence(rate);
      if (ratePence >= 0) {
        // 10 decimal places of GBP, using integer arithmetic throughout.
        const scaled = BigInt(tokens) * BigInt(ratePence) * 100n;
        cost = `${scaled / 10000000000n}.${(scaled % 10000000000n)
          .toString()
          .padStart(10, "0")}`;
      }
    } catch {
      /* Unconfigured or invalid price means unknown cost. */
    }
  }
  await supabaseAdmin
    .from("provider_usage")
    .insert({
      user_id: userId,
      feature,
      tokens,
      audio_seconds: seconds,
      estimated_cost_gbp: cost,
      status: "completed",
    });
}
