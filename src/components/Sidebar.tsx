"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon } from "./Icon";
import type { NavItem } from "@/lib/roles";
import { logout } from "@/server/auth-actions";

export function AppShell({
  nav, userName, roleLabel, canLogVisit, children,
}: { nav: NavItem[]; userName: string; roleLabel: string; canLogVisit: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));
  const current = nav.find((n) => n.href !== "/" && isActive(n.href)) ?? (pathname === "/" ? nav[0] : undefined);
  // Forms have their own sticky Save bar at the bottom, so the tab bar steps aside there.
  const isForm = /\/(new|edit|merge)$/.test(pathname) || pathname === "/account";
  const pick = (...keys: string[]) => keys.map((k) => nav.find((n) => n.key === k)).find(Boolean);
  const tabs = [pick("dashboard"), pick("schools", "prospects"), pick("visits"), pick("followups"), pick("opportunities", "pipeline")].filter(Boolean) as NavItem[];

  const sidebar = (
    <div className="flex h-full flex-col bg-brand-900 text-slate-200">
      <div className="flex items-center gap-3 px-5 py-5">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white p-1">
          <Image src="/brand/stemlearn-mark.png" alt="STEMLearn.AI" width={28} height={28} priority />
        </div>
        <div>
          <div className="text-sm font-semibold text-white">School Sales CRM</div>
          <div className="text-[11px] text-slate-400">Gujarat Sales</div>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {nav.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            onClick={() => setOpen(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition lg:py-2 ${
              isActive(item.href) ? "bg-white/10 font-medium text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Icon name={item.icon} />
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="pb-safe border-t border-white/10 p-4">
        <Link href="/account" onClick={() => setOpen(false)} className="block truncate text-sm font-medium text-white hover:underline">{userName}</Link>
        <div className="truncate text-xs text-slate-400">{roleLabel}</div>
        <form action={logout}>
          <button className="mt-3 flex min-h-[40px] items-center gap-2 text-xs text-slate-300 hover:text-white lg:min-h-0">
            <Icon name="logout" className="h-3.5 w-3.5" /> Sign out
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <aside className="pt-safe absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-brand-900 shadow-xl">
            <button className="absolute right-2 top-2 z-10 grid h-10 w-10 place-items-center rounded-lg text-slate-300 pt-safe" onClick={() => setOpen(false)} aria-label="Close menu">
              <Icon name="x" className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="pt-safe sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur lg:hidden">
          <div className="flex items-center gap-2 px-2 py-1.5">
            <button className="grid h-11 w-11 place-items-center rounded-lg text-slate-600 active:bg-slate-100" onClick={() => setOpen(true)} aria-label="Open menu">
              <Icon name="menu" className="h-5 w-5" />
            </button>
            <Image src="/brand/stemlearn-mark.png" alt="STEMLearn.AI" width={24} height={24} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{current?.label ?? "School Sales CRM"}</span>
            {canLogVisit && (
              <Link href="/visits/new" className="btn-primary min-h-[40px] px-3 text-xs" aria-label="Log a visit">
                <Icon name="plus" className="h-4 w-4" /> Visit
              </Link>
            )}
          </div>
        </header>
        <main className={`mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-6 lg:px-8 ${isForm ? "" : "pb-24 lg:pb-6"}`}>{children}</main>
        {!isForm && (
          <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden" aria-label="Quick navigation">
            <div className="grid" style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}>
              {tabs.map((t) => (
                <Link key={t.key} href={t.href}
                  className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] ${isActive(t.href) ? "font-semibold text-brand-700" : "text-slate-500"}`}>
                  <Icon name={t.icon} className="h-5 w-5" />
                  <span className="max-w-full truncate">{SHORT[t.key] ?? t.label}</span>
                </Link>
              ))}
              <button type="button" onClick={() => setOpen(true)}
                className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] text-slate-500">
                <Icon name="menu" className="h-5 w-5" />
                <span>More</span>
              </button>
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}

const SHORT: Partial<Record<string, string>> = {
  dashboard: "Home", prospects: "Prospects", schools: "Schools", visits: "Visits", followups: "Tasks", opportunities: "Deals", pipeline: "Pipeline",
};
