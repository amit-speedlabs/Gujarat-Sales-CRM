"use client";

import { Children, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { filterOptions, SEARCH_THRESHOLD, type SelectOption } from "@/lib/select-search";

type ChangeEvent = { target: { value: string; name?: string } };

export type SearchSelectProps = {
  name?: string;
  id?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (e: ChangeEvent) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  children?: React.ReactNode;
  "aria-label"?: string;
  /** Force the search box on or off. By default it shows for lists of SEARCH_THRESHOLD or more. */
  searchable?: boolean;
};

function textOf(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

/** Read <option> children (including ones inside fragments) the same way a native <select> would. */
function readOptions(children: React.ReactNode): SelectOption[] {
  const out: SelectOption[] = [];
  const walk = (nodes: React.ReactNode) =>
    Children.forEach(nodes, (child) => {
      if (!isValidElement<{ value?: string | number; children?: React.ReactNode; disabled?: boolean }>(child)) return;
      if (child.type === "option") {
        const label = textOf(child.props.children).replace(/\s+/g, " ").trim();
        out.push({ value: child.props.value !== undefined ? String(child.props.value) : label, label, disabled: !!child.props.disabled });
      } else if (child.props.children) {
        walk(child.props.children);
      }
    });
  walk(children);
  return out;
}

/** What a native select would show/submit for a value: the matching option, else the first enabled one. */
function resolve(options: SelectOption[], value: string | undefined): string {
  if (value !== undefined && options.some((o) => o.value === value)) return value;
  return options.find((o) => !o.disabled)?.value ?? "";
}

const MOBILE_QUERY = "(max-width: 639px)";

/**
 * Drop-in replacement for <select> with type-to-filter search.
 * Takes the same <option> children and props (name, value/defaultValue, onChange, required, disabled),
 * and submits the same value through a hidden-but-validated input, so forms and filters work unchanged.
 * On phones the list opens as a sheet; on larger screens as a popover anchored to the field.
 */
export function SearchSelect({
  name, id, value, defaultValue, onChange, required, disabled, className = "", children, searchable, ...rest
}: SearchSelectProps) {
  const options = useMemo(() => readOptions(children), [children]);
  const controlled = value !== undefined;
  const [inner, setInner] = useState(() => resolve(options, defaultValue));
  const current = controlled ? resolve(options, value) : resolve(options, inner);
  const selected = options.find((o) => o.value === current);
  // A disabled "" option ("Select school…") is a placeholder, not a choice in the list.
  const placeholder = options.find((o) => o.value === "" && o.disabled)?.label ?? "Select…";
  const choices = useMemo(() => options.filter((o) => !(o.value === "" && o.disabled)), [options]);
  const showSearch = searchable ?? choices.length >= SEARCH_THRESHOLD;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const [mobile, setMobile] = useState(false);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
  const [title, setTitle] = useState("");
  const [missing, setMissing] = useState(false);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const uid = useId();
  const listId = `${uid}-list`;
  const optId = (i: number) => `${uid}-opt-${i}`;

  const filtered = useMemo(() => filterOptions(choices, showSearch ? query : ""), [choices, query, showSearch]);

  // Native selects go back to their default when the form is reset (ActionForm does this after a save).
  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form || controlled) return;
    const onReset = () => setTimeout(() => { setInner(resolve(options, defaultValue)); setMissing(false); });
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [controlled, options, defaultValue]);

  const place = useCallback(() => {
    const t = triggerRef.current;
    if (!t) return;
    const r = t.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 8;
    const above = r.top - 8;
    const width = Math.max(r.width, 240);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    if (below < 260 && above > below) setPos({ left, width, bottom: window.innerHeight - r.top + 4, maxHeight: Math.min(360, above) });
    else setPos({ left, width, top: r.bottom + 4, maxHeight: Math.min(360, below) });
  }, []);

  const openList = (initialQuery = "") => {
    if (disabled) return;
    setMobile(window.matchMedia(MOBILE_QUERY).matches);
    setTitle(triggerRef.current?.labels?.[0]?.textContent?.replace("*", "").trim() || rest["aria-label"] || placeholder.replace(/…$/, ""));
    setQuery(initialQuery);
    const start = filterOptions(choices, showSearch ? initialQuery : "");
    const idx = start.findIndex((o) => o.value === current);
    setActive(idx >= 0 ? idx : start.findIndex((o) => !o.disabled));
    place();
    setOpen(true);
  };

  const close = (refocus = true) => {
    setOpen(false);
    setQuery("");
    if (refocus) triggerRef.current?.focus();
  };

  const choose = (o: SelectOption) => {
    if (o.disabled) return;
    setMissing(false);
    if (!controlled) setInner(o.value);
    if (o.value !== current) onChange?.({ target: { value: o.value, name } });
    close();
  };

  // Focus the search box (or the list) when opening; keep the popover pinned while the page scrolls.
  useLayoutEffect(() => {
    if (!open) return;
    // On phones a long list gets the keyboard straight away; a short one stays tappable without it.
    const typeFirst = showSearch && (!mobile || choices.length >= 15);
    (typeFirst ? searchRef.current : listRef.current)?.focus({ preventScroll: true });
    if (mobile) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = prev; };
    }
    const onMove = () => place();
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => { window.removeEventListener("resize", onMove); window.removeEventListener("scroll", onMove, true); };
  }, [open, mobile, showSearch, place, choices.length]);

  // Close when tapping or clicking anywhere else.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      close(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  });

  useEffect(() => {
    if (open && active >= 0) document.getElementById(optId(active))?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, active]);

  // Keep the highlighted row on a real match as the query changes.
  useEffect(() => {
    if (open) setActive(filtered.findIndex((o) => !o.disabled));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const move = (from: number, step: number) => {
    if (!filtered.length) return -1;
    let i = from;
    for (let n = 0; n < filtered.length; n++) {
      i = (i + step + filtered.length) % filtered.length;
      if (!filtered[i].disabled) return i;
    }
    return from;
  };

  const onPanelKey = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case "ArrowDown": e.preventDefault(); setActive((a) => move(a, 1)); break;
      case "ArrowUp": e.preventDefault(); setActive((a) => move(a < 0 ? 0 : a, -1)); break;
      case "Home": if (!showSearch) { e.preventDefault(); setActive(move(-1, 1)); } break;
      case "End": if (!showSearch) { e.preventDefault(); setActive(move(0, -1)); } break;
      case "Enter": e.preventDefault(); if (filtered[active]) choose(filtered[active]); break;
      case "Escape": e.preventDefault(); e.stopPropagation(); close(); break;
      case "Tab": close(false); break;
      default:
        // Short lists without a search box: jump to the next option starting with the typed letter.
        if (!showSearch && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const k = e.key.toLowerCase();
          for (let n = 1; n <= filtered.length; n++) {
            const i = (active + n) % filtered.length;
            if (!filtered[i].disabled && filtered[i].label.toLowerCase().startsWith(k)) { setActive(i); break; }
          }
        }
    }
  };

  const onTriggerKey = (e: React.KeyboardEvent) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); openList(); return; }
    // Typing on a closed searchable field opens it with that letter already in the box.
    if (showSearch && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openList(e.key); }
  };

  // Layout classes (width, grid span) stay on the wrapper; the field look stays on the button.
  const wrapperClass = className.split(/\s+/).filter((c) => c && c !== "input").join(" ");

  const list = (
    <ul ref={listRef} id={listId} role="listbox" tabIndex={-1} aria-label={title}
      className="overflow-y-auto overscroll-contain py-1 focus:outline-none"
      onKeyDown={onPanelKey}
      aria-activedescendant={active >= 0 ? optId(active) : undefined}>
      {filtered.map((o, i) => (
        <li key={`${o.value}-${i}`} id={optId(i)} role="option" aria-selected={o.value === current} aria-disabled={o.disabled || undefined}
          onPointerEnter={() => !o.disabled && setActive(i)}
          onClick={() => choose(o)}
          className={`flex min-h-[44px] cursor-pointer items-center gap-2 px-3 py-2 text-base sm:min-h-0 sm:text-sm ${
            o.disabled ? "cursor-not-allowed text-slate-300" : i === active ? "bg-brand-50 text-brand-900" : "text-slate-700"
          } ${o.value === current ? "font-semibold" : ""}`}>
          <span className="w-4 shrink-0 text-brand-600" aria-hidden>{o.value === current ? "✓" : ""}</span>
          <span className="min-w-0 break-words">{o.label || "—"}</span>
        </li>
      ))}
      {!filtered.length && <li className="px-3 py-3 text-sm text-slate-500">No matches for “{query}”</li>}
    </ul>
  );

  const search = showSearch && (
    <div className="border-b border-slate-100 p-2">
      <input ref={searchRef} type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onPanelKey}
        role="combobox" aria-expanded aria-controls={listId} aria-autocomplete="list" aria-label={`Search ${title}`}
        aria-activedescendant={active >= 0 ? optId(active) : undefined}
        placeholder="Type to search…" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done"
        className="input" />
    </div>
  );

  const panel = open && (mobile ? (
    <div className="fixed inset-0 z-[60] flex flex-col bg-slate-900/40" role="presentation">
      <div ref={panelRef} role="dialog" aria-modal aria-label={title}
        className={`flex max-h-[85dvh] flex-col bg-white shadow-xl ${showSearch ? "rounded-b-2xl" : "mt-auto rounded-t-2xl pb-[env(safe-area-inset-bottom)]"}`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2">
          <span className="truncate text-sm font-semibold text-slate-800">{title}</span>
          <button type="button" onClick={() => close()} className="tap -mr-2 px-2 text-sm font-medium text-brand-700">Close</button>
        </div>
        {search}
        {list}
      </div>
    </div>
  ) : pos && (
    <div ref={panelRef} style={{ position: "fixed", left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}
      className="z-[60] flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
      {search}
      {list}
    </div>
  ));

  return (
    <div className={`relative ${wrapperClass}`}>
      <button ref={triggerRef} type="button" id={id} disabled={disabled}
        role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-label={rest["aria-label"]} aria-required={required || undefined}
        onClick={() => (open ? close() : openList())} onKeyDown={onTriggerKey}
        aria-invalid={missing || undefined} aria-describedby={missing ? `${uid}-err` : undefined}
        className={`input flex items-center justify-between gap-1 pr-2 text-left ${missing ? "border-rose-400 ring-2 ring-rose-100" : ""} disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500`}>
        <span className={`min-w-0 truncate ${selected && !(selected.value === "" && selected.disabled) ? "" : "text-slate-400"}`}>
          {selected && !(selected.value === "" && selected.disabled) ? selected.label || "—" : placeholder}
        </span>
        <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-slate-400" fill="currentColor">
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
        </svg>
      </button>
      {/* Carries the value into FormData and keeps the browser's "required" check (hidden inputs skip it). */}
      <input ref={inputRef} tabIndex={-1} aria-hidden name={name} value={current} required={required} disabled={disabled}
        onChange={() => {}}
        onInvalid={(e) => {
          // The real input is invisible, so show our own message and move focus to the visible field
          // (only when it is the first invalid field, like the browser would).
          e.preventDefault();
          setMissing(true);
          const el = e.currentTarget;
          const first = el.form?.querySelector("input:invalid, select:invalid, textarea:invalid");
          if (!first || first === el) setTimeout(() => triggerRef.current?.focus());
        }}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px w-full opacity-0" />
      {missing && <p id={`${uid}-err`} className="mt-1 text-xs text-rose-600">Please choose an option.</p>}
      {typeof document !== "undefined" && panel ? createPortal(panel, document.body) : null}
    </div>
  );
}
