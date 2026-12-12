"use client";

import { useState } from "react";

/**
 * On phones, folds a filter form's dropdowns behind a "Filters" button so the list starts near the top
 * of the screen. On tablets and desktops the filters are always shown. `display: contents` keeps the
 * children laid out in the parent form's grid.
 */
export function FilterToggle({ active, children }: { active: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className={`btn-secondary col-span-2 justify-between sm:hidden ${active ? "border-brand-300 text-brand-700" : ""}`}>
        <span>{open ? "Hide filters" : "Filters"}{active ? ` · ${active} on` : ""}</span>
        <span aria-hidden className={`transition ${open ? "rotate-180" : ""}`}>▾</span>
      </button>
      <div className={`${open ? "contents" : "hidden"} sm:contents`}>{children}</div>
    </>
  );
}
