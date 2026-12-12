import Link from "next/link";
import { istDateString } from "@/lib/format";
import { SearchSelect } from "@/components/SearchSelect";

/** GET form with an optional text search, from/to dates, an optional salesperson picker and quick presets. */
export function RangeFilter({
  from, to, owner, owners, extra, basePath, q, searchPlaceholder, plain,
}: {
  from: string; to: string; owner?: string; owners?: { id: string; name: string }[];
  extra?: Record<string, string | undefined>; basePath: string;
  /** Pass a placeholder to show a search box (submitted as `q`). */
  q?: string; searchPlaceholder?: string;
  /** Drop the card frame, for use inside another card. */
  plain?: boolean;
}) {
  const today = istDateString();
  const weekAgo = istDateString(new Date(Date.now() - 6 * 864e5));
  const monthStart = `${today.slice(0, 8)}01`;
  const link = (f: string, t: string) => {
    const sp = new URLSearchParams({ ...(Object.fromEntries(Object.entries(extra ?? {}).filter(([, v]) => v)) as Record<string, string>), from: f, to: t });
    if (owner) sp.set("owner", owner);
    if (q) sp.set("q", q);
    return `${basePath}?${sp}`;
  };
  return (
    // Keyed on the applied values: the inputs are uncontrolled, so without a new key React keeps the
    // old dates on screen when a quick pick (client-side navigation) changes the URL.
    <form key={[from, to, owner ?? "", q ?? ""].join("|")} method="get" className={`${plain ? "" : "card p-3 "}mb-4 flex flex-wrap items-end gap-2`}>
      {Object.entries(extra ?? {}).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
      {searchPlaceholder && (
        <div className="w-full sm:w-auto sm:min-w-[16rem] sm:flex-1">
          <label className="label" htmlFor="q">Search</label>
          <input id="q" name="q" type="search" defaultValue={q} placeholder={searchPlaceholder} className="input" />
        </div>
      )}
      <div>
        <label className="label" htmlFor="from">From</label>
        <input id="from" name="from" type="date" defaultValue={from} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="to">To</label>
        <input id="to" name="to" type="date" defaultValue={to} className="input" />
      </div>
      {owners && (
        <div className="min-w-[10rem] flex-1 sm:flex-none">
          <label className="label" htmlFor="owner">Salesperson</label>
          <SearchSelect id="owner" name="owner" defaultValue={owner ?? ""} className="input">
            <option value="">Everyone</option>
            {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </SearchSelect>
        </div>
      )}
      <button className="btn-secondary">Apply</button>
      <div className="flex gap-1 text-xs">
        <Link className="btn-ghost px-2 py-1 text-xs" href={link(today, today)}>Today</Link>
        <Link className="btn-ghost px-2 py-1 text-xs" href={link(weekAgo, today)}>7 days</Link>
        <Link className="btn-ghost px-2 py-1 text-xs" href={link(monthStart, today)}>This month</Link>
      </div>
    </form>
  );
}
