"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
export default function Onboarding() {
  const [form, setForm] = useState({
    work_type: "sole_trader",
    business_name: "",
    activity: "",
    vat_registered: null as boolean | null,
    bookkeeping_basis: "cash",
    capture_method: "voice",
    mtd_interest: false,
  });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const auth = async () => ({
    Authorization: `Bearer ${
      (await supabase.auth.getSession()).data.session?.access_token
    }`,
  });
  useEffect(() => {
    (async () => {
      const res = await fetch("/api/preferences", { headers: await auth() });
      const data = await res.json();
      if (data.preferences) setForm((f) => ({ ...f, ...data.preferences }));
    })().catch(() => {});
  }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/preferences", {
        method: "POST",
        headers: { ...(await auth()), "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      setMessage(
        res.ok
          ? "Setup saved. You can start recording transactions."
          : data.error
      );
    } catch {
      setMessage("Could not save. Please retry.");
    } finally {
      setBusy(false);
    }
  }
  const input = "mt-2 w-full rounded-xl border border-stone-300 bg-white p-3";
  return (
    <div className="w-full min-w-0 space-y-6">
      <h1 className="text-2xl font-semibold text-slate-800">A little about your work</h1>
      <p className="muted">
        Optional setup. No bank connection or tax credentials needed.
      </p>
      <form onSubmit={save} className="card grid gap-6 md:grid-cols-2">
        <fieldset className="md:col-span-2">
          <legend className="font-semibold">How do you work?</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[
              ["sole_trader", "Sole trader / Self-employed"],
              ["freelancer", "Freelancer"],
              ["landlord", "Landlord"],
            ].map(([value, label]) => (
              <label
                key={value}
                className="rounded-xl border border-stone-300 p-4"
              >
                <input
                  type="radio"
                  checked={form.work_type === value}
                  onChange={() => setForm({ ...form, work_type: value })}
                  name="work"
                />{" "}
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block">
          Business name (optional)
          <input
            className={input}
            maxLength={200}
            value={form.business_name}
            onChange={(e) =>
              setForm({ ...form, business_name: e.target.value })
            }
          />
        </label>
        <label className="block">
          What do you do? (optional)
          <input
            className={input}
            maxLength={500}
            value={form.activity}
            onChange={(e) => setForm({ ...form, activity: e.target.value })}
          />
        </label>
        <label className="block">
          VAT registered?
          <select
            className={input}
            value={
              form.vat_registered === null
                ? "unsure"
                : String(form.vat_registered)
            }
            onChange={(e) =>
              setForm({
                ...form,
                vat_registered:
                  e.target.value === "unsure"
                    ? null
                    : e.target.value === "true",
              })
            }
          >
            <option value="unsure">Skip / unsure</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        </label>
        <label className="block">
          Record-keeping basis
          <select
            className={input}
            value={form.bookkeeping_basis}
            onChange={(e) =>
              setForm({ ...form, bookkeeping_basis: e.target.value })
            }
          >
            <option value="cash">
              Cash basis - when money is paid or received
            </option>
            <option value="traditional">
              Traditional accounting - review with your accountant
            </option>
            <option value="unsure">Unsure</option>
          </select>
        </label>
        <label className="block">
          How would you like to record transactions?
          <select
            className={input}
            value={form.capture_method}
            onChange={(e) =>
              setForm({ ...form, capture_method: e.target.value })
            }
          >
            {[
              ["voice", "Voice"],
              ["receipt", "Receipts"],
              ["spreadsheet", "Spreadsheets"],
              ["manual", "Manual entry"],
              ["bank", "Optional bank connection"],
            ].map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="flex gap-3 md:col-span-2">
          <input
            type="checkbox"
            checked={form.mtd_interest}
            onChange={(e) =>
              setForm({ ...form, mtd_interest: e.target.checked })
            }
          />
          Register my interest in future HMRC filing. This stores a preference;
          no paid plan or filing is activated.
        </label>
        <p className="text-sm muted md:col-span-2">
          UK tax year: 6 April to 5 April. Recording basis does not by itself implement accrual
          adjustments.
        </p>
        <button disabled={busy} className="btn btn-accent justify-self-start px-6 py-3">
          {busy ? "Saving..." : "Save setup"}
        </button>
        <p role="status" className="md:col-span-2">{message}</p>
      </form>
      <Link href="/dashboard" className="inline-block text-teal-800 underline">
        Skip / continue to dashboard
      </Link>
    </div>
  );
}
