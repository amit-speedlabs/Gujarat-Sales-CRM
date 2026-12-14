"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Reminder for users still on the password an admin gave them. Never blocks the page. */
export function PasswordBanner() {
  if (usePathname() === "/account") return null;
  return (
    <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      You are still using the password you were given. <Link href="/account" className="font-medium underline">Set your own password</Link> when you have a minute.
    </div>
  );
}
