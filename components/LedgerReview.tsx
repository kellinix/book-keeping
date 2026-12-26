"use client";
import { useState } from "react";
import { supabase } from "../lib/supabaseClient";

export default function LedgerReview({
  transaction,
  onChanged,
}: {
  transaction: Record<string, any>;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false),
    [events, setEvents] = useState<any[]>([]),
    [message, setMessage] = useState("");
  const [kind, setKind] = useState(transaction.entry_kind || "standard");
  const [percent, setPercent] = useState(
    String(transaction.business_use_percent ?? 100)
  );
  const [reason, setReason] = useState("");
  async function history() {
    setOpen(!open);
    if (open) return;
    const { data, error } = await supabase
      .from("ledger_events")
      .select("happened_at,operation,previous_values,new_values")
      .eq("transaction_id", transaction.id)
      .order("happened_at", { ascending: false })
      .limit(20);
    if (error)
      setMessage(
        "History is unavailable until the ledger migration is installed."
      );
    else setEvents(data || []);
  }
  async function save(values: Record<string, unknown>) {
    setMessage("");
    try {
      const token = (await supabase.auth.getSession()).data.session
        ?.access_token;
      const response = await fetch(`/api/transactions/${transaction.id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(values),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save");
      setMessage("Saved; previous values retained in history.");
      onChanged();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save");
    }
  }
  async function reverse() {
    if (
      !reason.trim() ||
      !window.confirm(
        "Create a reversing entry and lock both records? The original will remain in your history."
      )
    )
      return;
    try {
      const token = (await supabase.auth.getSession()).data.session
        ?.access_token;
      const response = await fetch(
        `/api/transactions/${transaction.id}/reverse`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            approved: true,
            reason,
            date: new Date().toISOString().slice(0, 10),
          }),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setMessage("Reversing entry created; history retained.");
      onChanged();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Reversal failed");
    }
  }
  return (
    <div className="min-w-48">
      <button
        onClick={history}
        className="rounded-lg border border-stone-300 px-3 py-2 text-xs"
      >
        Review / history
      </button>
      {open && (
        <div className="mt-3 space-y-3 rounded-xl border bg-white p-3 text-xs">
          <label className="block">
            Record kind
            <select
              className="mt-1 w-full rounded border p-2"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              {[
                "standard",
                "transfer",
                "owner_contribution",
                "owner_withdrawal",
                "personal",
                "expense_refund",
                "income_refund",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="block">
            Business use %
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
              className="mt-1 w-full rounded border p-2"
            />
          </label>
          <label className="block">
            Reason for adjustment
            <input
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 w-full rounded border p-2"
            />
          </label>
          <button
            disabled={!reason.trim()}
            onClick={() =>
              save({
                entry_kind: kind,
                business_use_percent: Number(percent),
                adjustment_reason: reason,
              })
            }
            className="btn border disabled:opacity-40"
          >
            Save classification
          </button>
          <button
            onClick={() =>
              save({ reconciled_at: transaction.reconciled_at ? null : true })
            }
            className="btn border"
          >
            {transaction.reconciled_at
              ? "Mark unreconciled"
              : "Mark reconciled"}
          </button>
          <button
            onClick={() =>
              save({
                excluded_from_reports: !transaction.excluded_from_reports,
              })
            }
            className="btn border"
          >
            {transaction.excluded_from_reports
              ? "Restore to reports"
              : "Exclude from reports"}
          </button>
          <p>
            Reconcile only after checking the source statement or payment
            evidence.
          </p>
          <p role="status">{message}</p>
          <button
            onClick={reverse}
            disabled={!reason.trim() || transaction.is_locked}
            className="btn border disabled:opacity-40"
          >
            Reverse record (today)
          </button>
          <h3 className="font-semibold">Recent changes</h3>
          {events.map((e, i) => (
            <div key={i} className="border-t pt-2">
              <p>
                {e.happened_at}: {e.operation}
              </p>
              <p>
                {Object.keys(e.new_values || {})
                  .filter(
                    (k) =>
                      JSON.stringify(e.new_values[k]) !==
                      JSON.stringify(e.previous_values?.[k])
                  )
                  .slice(0, 12)
                  .join(", ")}
              </p>
              {e.new_values?.adjustment_reason && (
                <p>Reason: {e.new_values.adjustment_reason}</p>
              )}
            </div>
          ))}
          {!events.length && <p>No history recorded in this view.</p>}
        </div>
      )}
    </div>
  );
}
