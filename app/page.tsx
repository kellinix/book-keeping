import Link from "next/link";

const sections = [
  [
    "Voice bookkeeping",
    "Say: I spent £35 on petrol today. Review the date, amount and suggested category in an editable draft before you approve it.",
  ],
  [
    "Keep your spreadsheets",
    "Upload CSV or Excel records, map your columns and review transactions. A bank connection is optional.",
    "/example-transactions.csv",
    "Download example CSV",
  ],
  [
    "Snap your receipts",
    "Upload a photo or PDF and review the extracted details. Check VAT evidence and business use before deciding tax treatment.",
  ],
  [
    "Ask VoiceLedger",
    "Ask questions about your business money in plain English. Supported questions use verified ledger calculations, with a reporting period and supporting records.",
  ],
  [
    "Prepare for Making Tax Digital",
    "Organise records, check what needs review and explore Income Tax MTD thresholds. HMRC filing integration: In Development. Record keeping alone does not satisfy every MTD software requirement.",
    "/tax",
    "Explore Tax & MTD",
  ],
  [
    "Connect a bank if you want to",
    "Use voice, receipts, spreadsheets or manual entry without connecting a bank. Optional supported connections use a banking provider's consent journey. Never share banking passwords with VoiceLedger.",
  ],
];
export default function Home() {
  return (
    <main className="min-h-screen bg-[#f5f0e8] text-stone-900">
      <nav className="border-b border-stone-200">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <Link href="/" className="text-xl font-bold text-teal-800">
            VoiceLedger
          </Link>
          <div className="flex flex-wrap gap-5 text-sm">
            <a href="#how-it-works">How it works</a>
            <a href="#pricing">Pricing</a>
            <Link href="/auth/login">Sign in</Link>
          </div>
        </div>
      </nav>
      <section className="mx-auto grid max-w-6xl gap-12 px-6 py-20 lg:grid-cols-2 lg:py-28">
        <div>
          <p className="mb-5 text-sm font-semibold uppercase tracking-widest text-teal-800">
            Built for UK sole traders and freelancers
          </p>
          <h1
            className="text-5xl leading-tight md:text-6xl"
            style={{ fontFamily: "Georgia, serif" }}
          >
            Making Tax Digital,
            <br />
            <span className="text-teal-700">Made Simple.</span>
          </h1>
          <p className="mt-6 text-xl font-medium">
            Speak it. Snap it. Import it. Stay ready for HMRC.
          </p>
          <p className="mt-5 leading-relaxed text-stone-600">
            Bookkeeping shouldn't feel like another job. Record what you earn
            and spend using your voice, receipts or spreadsheets. VoiceLedger
            helps organise your finances and keeps your records ready for tax
            time.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/auth/register"
              className="rounded-xl bg-teal-700 px-6 py-4 font-semibold text-white"
            >
              Start Free
            </Link>
            <a
              href="#how-it-works"
              className="rounded-xl border border-stone-400 px-6 py-4"
            >
              See How It Works
            </a>
          </div>
          <Link
            href="/demo"
            className="mt-5 inline-block text-teal-800 underline"
          >
            Explore an example business
          </Link>
        </div>
        <div className="rounded-3xl bg-stone-900 p-8 text-white shadow-xl">
          <p className="text-xs uppercase tracking-widest text-teal-300">
            Illustrative voice draft - no real records
          </p>
          <h2 className="mt-8 text-2xl">
            What happened with your money today?
          </h2>
          <p className="my-6 rounded-xl bg-white/10 p-5">
            A customer paid me £250 for cleaning today.
          </p>
          <dl className="grid grid-cols-2 gap-4">
            <dt>Money In</dt>
            <dd>£250.00 GBP</dd>
            <dt>Suggested category</dt>
            <dd>Revenue</dd>
            <dt>Customer</dt>
            <dd>Not provided</dd>
            <dt>Status</dt>
            <dd className="text-amber-300">Needs your approval</dd>
          </dl>
          <p className="mt-8 text-sm text-stone-300">
            Correct missing details, then approve. AI suggestions never decide
            whether an expense is allowable.
          </p>
          <Link
            href="/demo"
            className="mt-6 block rounded-xl bg-teal-700 p-4 text-center font-semibold"
          >
            Try the illustrative workflow
          </Link>
        </div>
      </section>
      <div className="bg-[#e8e0d0] px-6 py-6">
        <ul className="mx-auto grid max-w-6xl gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          {[
            "No accounting experience required",
            "No bank connection needed",
            "You approve AI suggestions",
            "Built for UK sole traders",
          ].map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
      <section id="how-it-works" className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="text-3xl font-semibold">
          Four steps to organised books
        </h2>
        <div className="mt-8 grid gap-6 md:grid-cols-4">
          {[
            ["Record it", "Speak, snap, upload or type."],
            [
              "Let AI organise it",
              "Extract relevant details and suggest categories.",
            ],
            ["Review it", "Approve or correct proposed transactions."],
            [
              "Stay organised",
              "See income, expenses and records ready for export.",
            ],
          ].map(([title, text], i) => (
            <div
              key={title}
              className="rounded-2xl border border-stone-300 p-6"
            >
              <p className="text-teal-800">0{i + 1}</p>
              <h3 className="my-3 text-lg font-semibold">{title}</h3>
              <p className="text-sm text-stone-600">{text}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-6 px-6 pb-20 md:grid-cols-2">
        {sections.map(([title, text, href, label]) => (
          <article key={title} className="rounded-2xl bg-white/60 p-8">
            <h2 className="text-2xl font-semibold">{title}</h2>
            <p className="mt-4 leading-relaxed text-stone-600">{text}</p>
            {href && (
              <Link
                href={href}
                className="mt-5 inline-block text-teal-800 underline"
              >
                {label}
              </Link>
            )}
          </article>
        ))}
      </section>
      <section id="pricing" className="bg-[#e8e0d0] px-6 py-16">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-3xl font-semibold">
            Simple pricing, taking shape
          </h2>
          <p className="mt-3 text-stone-600">
            Provisional plans. Paid subscriptions are not currently available;
            prices and allowances may change.
          </p>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {[
              [
                "Free",
                "£0",
                "Manual bookkeeping, dashboard, search, CSV export and limited voice capture.",
              ],
              [
                "Plus",
                "£7.99 / month proposed",
                "Planned higher voice allowance, receipt reading, spreadsheet imports, Ask VoiceLedger and reports.",
              ],
              [
                "MTD",
                "£12.99 / month proposed",
                "Planned supported HMRC filing and deadline workflows. In development; unavailable for purchase.",
              ],
            ].map(([name, price, text]) => (
              <article key={name} className="rounded-2xl bg-[#f5f0e8] p-7">
                <h3 className="text-lg font-semibold">{name}</h3>
                <p className="my-4 text-2xl">{price}</p>
                <p className="text-sm leading-relaxed text-stone-600">{text}</p>
                <Link
                  href={name === "Free" ? "/auth/register" : "/tax"}
                  className="mt-6 inline-block text-teal-800 underline"
                >
                  {name === "Free"
                    ? "Start Free"
                    : "Register interest in Settings"}
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-3xl px-6 py-20">
        <h2 className="mb-6 text-3xl font-semibold">
          Your questions, answered
        </h2>
        {[
          [
            "Do I need to connect my bank?",
            "No. Speak, upload receipts, import spreadsheets or add records manually.",
          ],
          [
            "Does AI save entries automatically?",
            "Voice and receipt extraction produce suggestions for you to review. You decide what to save and how to classify it.",
          ],
          [
            "Can VoiceLedger file with HMRC?",
            "No. HMRC filing integration is in development. Use recognised compatible software for submissions.",
          ],
          [
            "What happens to my audio?",
            "Audio is sent to our AI provider to transcribe. Raw audio storage is off by default. Check your workspace privacy settings before uploading financial information.",
          ],
        ].map(([q, a]) => (
          <details key={q} className="border-b border-stone-300 py-5">
            <summary className="cursor-pointer font-semibold">{q}</summary>
            <p className="mt-3 text-stone-600">{a}</p>
          </details>
        ))}
      </section>
      <section className="px-6 pb-24 text-center">
        <h2 className="text-4xl" style={{ fontFamily: "Georgia, serif" }}>
          A little bookkeeping. A lot less catching up.
        </h2>
        <Link
          href="/auth/register"
          className="mt-8 inline-block rounded-xl bg-teal-700 px-8 py-4 font-semibold text-white"
        >
          Start Free
        </Link>
      </section>
      <footer className="border-t border-stone-300 px-6 py-6 text-center text-sm text-stone-600">
        VoiceLedger - Record keeping and preparation. HMRC submissions
        unavailable.
      </footer>
    </main>
  );
}
