"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { Squares2X2Icon, ArrowsRightLeftIcon, ChartBarIcon, SparklesIcon, DocumentChartBarIcon, Cog6ToothIcon, ArrowRightOnRectangleIcon, Bars3Icon, XMarkIcon, MagnifyingGlassIcon, MicrophoneIcon, ChevronDownIcon } from "@heroicons/react/24/outline";

const links = [
  { href: "/dashboard", label: "Dashboard", icon: Squares2X2Icon },
  { href: "/transactions", label: "Transactions", icon: ArrowsRightLeftIcon },
  { href: "/tax", label: "Tax & MTD", icon: DocumentChartBarIcon },
  { href: "/reports", label: "Reports", icon: ChartBarIcon },
  { href: "/assistant", label: "Ask VoiceLedger", icon: SparklesIcon },
];

export default function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [email, setEmail] = useState("");
  useEffect(() => {
    let mounted = true;
    supabase.auth.getUser().then(({ data }) => { if (mounted) setEmail(data.user?.email || ""); });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setEmail(session?.user?.email || ""));
    return () => { mounted = false; data.subscription.unsubscribe(); };
  }, []);
  useEffect(() => { setOpen(false); setQuery(""); }, [pathname]);
  const results = [...links, { href: "/settings", label: "Settings", icon: Cog6ToothIcon }].filter(link => link.label.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="workspace min-h-screen">
      {open && <button aria-label="Close navigation" className="fixed inset-0 z-40 bg-slate-900/30 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={`workspace-sidebar fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r bg-white transition-transform lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex h-20 items-center justify-between px-6">
          <Link href="/dashboard" className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-800"><MicrophoneIcon className="h-7 w-7 text-emerald-600" />VoiceLedger</Link>
          <button className="lg:hidden" aria-label="Close menu" onClick={() => setOpen(false)}><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <nav aria-label="Workspace navigation" className="flex flex-1 flex-col px-4 py-5">
          <p className="mb-3 px-3 text-xs font-medium text-slate-400">WORKSPACE</p>
          <div className="space-y-1.5">{links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors ${pathname === href ? "bg-emerald-50 text-emerald-700" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}><Icon className="h-5 w-5" />{label}</Link>)}</div>
          <p className="mb-3 mt-10 px-3 text-xs font-medium text-slate-400">GENERAL</p>
          <Link href="/settings" className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm text-slate-500 hover:bg-slate-50"><Cog6ToothIcon className="h-5 w-5" />Settings</Link>
          <Link href="/onboarding" className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm text-slate-500 hover:bg-slate-50"><DocumentChartBarIcon className="h-5 w-5" />Business setup</Link>
          <div className="mt-auto pt-8"><div className="rounded-xl bg-emerald-50/70 p-4"><p className="text-sm font-semibold text-emerald-900">Your books, organised.</p><p className="mt-1 text-xs leading-5 text-emerald-700">Speak it. Snap it. Import it.</p><Link href="/demo" className="mt-3 inline-block text-xs font-semibold text-emerald-700 underline underline-offset-4">Explore example business</Link></div></div>
          {email && <button onClick={async () => { await supabase.auth.signOut(); window.location.assign("/auth/login"); }} className="mt-4 flex items-center gap-3 px-3 py-3 text-sm text-slate-500"><ArrowRightOnRectangleIcon className="h-5 w-5" />Sign out</button>}
        </nav>
      </aside>
      <div className="min-w-0 lg:pl-60">
        <header className="sticky top-0 z-30 flex h-20 items-center justify-between gap-4 border-b border-slate-100 bg-white px-4 md:px-7">
          <button aria-label="Open menu" onClick={() => setOpen(true)} className="lg:hidden"><Bars3Icon className="h-6 w-6" /></button>
          <div className="relative w-full max-w-sm"><MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" /><input aria-label="Find a workspace page" placeholder="Find a page..." value={query} onChange={event => setQuery(event.target.value)} className="w-full rounded-lg border-0 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none focus:ring-2 focus:ring-emerald-200" />{query && <div className="absolute top-12 w-full rounded-xl border border-slate-100 bg-white p-2 shadow-lg">{results.length ? results.map(link => <Link className="block rounded-lg px-3 py-2 text-sm hover:bg-emerald-50" key={link.href} href={link.href}>{link.label}</Link>) : <p className="px-3 py-2 text-sm text-slate-500">No matching pages</p>}</div>}</div>
          <Link href={email ? "/settings" : "/auth/login"} className="flex shrink-0 items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800">{email ? email[0].toUpperCase() : "V"}</span><span className="hidden sm:block"><span className="block max-w-48 truncate text-sm font-semibold text-slate-700">{email || "Your workspace"}</span><span className="block text-xs text-slate-400">{email ? "Account settings" : "Sign in"}</span></span><ChevronDownIcon className="hidden h-4 w-4 text-slate-400 sm:block" /></Link>
        </header>
        <main className="w-full min-w-0 p-4 md:p-7">{children}</main>
      </div>
    </div>
  );
}
