"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon } from "./Icon";
import type { NavItem } from "@/lib/roles";
import { logout } from "@/server/auth-actions";

export function AppShell({
  nav, userName, roleLabel, children,
}: { nav: NavItem[]; userName: string; roleLabel: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));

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
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
              isActive(item.href) ? "bg-white/10 font-medium text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Icon name={item.icon} />
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="border-t border-white/10 p-4">
        <Link href="/account" onClick={() => setOpen(false)} className="block truncate text-sm font-medium text-white hover:underline">{userName}</Link>
        <div className="truncate text-xs text-slate-400">{roleLabel}</div>
        <form action={logout}>
          <button className="mt-3 flex items-center gap-2 text-xs text-slate-300 hover:text-white">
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
          <aside className="absolute inset-y-0 left-0 w-72 shadow-xl">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
          <button className="btn-ghost -ml-2 px-2" onClick={() => setOpen(true)} aria-label="Open menu">
            <Icon name="menu" className="h-5 w-5" />
          </button>
          <Image src="/brand/stemlearn-mark.png" alt="STEMLearn.AI" width={24} height={24} />
          <span className="text-sm font-semibold">School Sales CRM</span>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
