"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
export default function UsagePanel() {
  const [usage, setUsage] = useState<any[]>([]),
    [error, setError] = useState("");
  useEffect(() => {
    (async () => {
      const token = (await supabase.auth.getSession()).data.session
        ?.access_token;
      const response = await fetch("/api/preferences", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setUsage(data.usage);
    })().catch((e) => setError(e.message));
  }, []);
  const month = new Date().toISOString().slice(0, 7);
  return (
    <section className="card space-y-3">
      <h2 className="font-semibold">Usage and privacy</h2>
      <p className="text-sm muted">
        AI audio, receipt and categorisation requests transmit the supplied
        information to OpenAI. Ask VoiceLedger currently calculates supported
        answers locally on the server, without sending your ledger to a model.
        Audio is not retained; use Clear transcript to remove it from the
        current view.
      </p>
      <p className="text-sm">
        Free monthly trial allowances: 30 voice requests, 30 extractions, 10
        receipt scans, 30 category suggestions and 5 file imports. Failed
        provider attempts count towards allowances. Paid plans and checkout are
        unavailable.
      </p>
      {error ? (
        <p role="status">{error}</p>
      ) : (
        <ul className="text-sm">
          {usage
            .filter((r) => r.month.startsWith(month))
            .map((r) => (
              <li key={r.feature}>
                {r.feature}: {r.requests} attempts this month
              </li>
            ))}
          {!usage.length && <li>No recorded usage yet.</li>}
        </ul>
      )}
      <Link href="/onboarding" className="text-sm text-teal-800 underline">
        Business setup and future MTD filing interest
      </Link>
    </section>
  );
}
