import Link from "next/link";
import SocietyHeader from "@/components/SocietyHeader";
import { requireStockAccess } from "@/lib/stock-guard";
import { fmtQty, getKnownTakers, getMonthTotals, getMoves, getStockItems, getTakers, monthOrNow } from "@/lib/stock";

export const dynamic = "force-dynamic";
export const metadata = { title: "Stock history · Sri Ram Garden", robots: { index: false, follow: false } };

const KIND = { in: { label: "Received", cls: "text-emerald-700" }, out: { label: "Issued", cls: "text-red-700" }, adjust: { label: "Count correction", cls: "text-amber-700" } } as const;

export default async function StockHistory({ searchParams }: { searchParams: Promise<{ item?: string; person?: string; month?: string }> }) {
  await requireStockAccess();
  const sp = await searchParams;
  const month = monthOrNow(sp.month);
  const itemId = Number(sp.item) > 0 && Number.isSafeInteger(Number(sp.item)) ? Number(sp.item) : undefined;
  const person = (sp.person ?? "").slice(0, 60);
  const [items, people, moves, takers, totals] = await Promise.all([
    getStockItems(true), getKnownTakers(), getMoves({ itemId, person, month }), getTakers(month), getMonthTotals(month),
  ]);
  const byPerson = new Map<string, typeof takers>();
  for (const t of takers) byPerson.set(t.person, [...(byPerson.get(t.person) ?? []), t]);
  const monthName = new Date(month + "-01T00:00:00Z").toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const spent = totals.reduce((s, t) => s + t.spent, 0);

  return (
    <main className="mx-auto w-full min-w-0 max-w-3xl px-4 py-6">
      <SocietyHeader right={<Link href="/staff/stock" className="underline text-slate-500">Back</Link>} />
      <h2 className="mb-3 text-lg font-bold uppercase tracking-wide">Stock history — {monthName}</h2>

      <form className="mb-5 grid gap-2 rounded-xl border bg-white p-3 sm:grid-cols-4" method="get">
        <input type="month" name="month" defaultValue={month} className="rounded-lg border px-2 py-2" aria-label="Month" />
        <select name="item" defaultValue={itemId ?? ""} className="rounded-lg border px-2 py-2" aria-label="Item">
          <option value="">All items</option>
          {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
        <input name="person" defaultValue={person} list="hist-people" maxLength={60} placeholder="Taken by…" className="rounded-lg border px-2 py-2" />
        <datalist id="hist-people">{people.map((p) => <option key={p} value={p} />)}</datalist>
        <div className="flex gap-2">
          <button className="flex-1 rounded-lg bg-slate-900 px-3 py-2 font-semibold text-white">Show</button>
          <a href={`/staff/stock/export?month=${month}`} className="rounded-lg border px-3 py-2 font-semibold">CSV</a>
        </div>
      </form>

      <section className="mb-6 rounded-xl border bg-white p-4">
        <h3 className="mb-2 font-semibold">Month summary</h3>
        {totals.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-500"><th className="py-1">Item</th><th>Received</th><th>Issued</th><th>Correction</th><th>Spent ₹</th></tr></thead>
              <tbody>{totals.map((t) => (
                <tr key={t.item} className="border-t"><td className="py-1.5">{t.item}</td><td>{fmtQty(t.received)} {t.unit}</td><td>{fmtQty(t.issued)} {t.unit}</td>
                  <td>{t.adjusted ? fmtQty(t.adjusted) : "–"}</td><td>{t.spent ? t.spent.toLocaleString("en-IN") : "–"}</td></tr>))}</tbody>
            </table>
            {spent > 0 && <p className="mt-2 text-sm">Total purchases: <b>₹{spent.toLocaleString("en-IN")}</b></p>}
          </div>
        ) : <p className="text-sm text-slate-500">No entries this month.</p>}
      </section>

      <section className="mb-6 rounded-xl border bg-white p-4">
        <h3 className="mb-2 font-semibold">Who took what</h3>
        {byPerson.size ? (
          <ul className="space-y-2 text-sm">
            {[...byPerson].map(([p, rows]) => (
              <li key={p} className="border-t pt-2">
                <Link href={`?month=${month}&person=${encodeURIComponent(p)}`} className="font-semibold underline">{p}</Link>
                <span className="text-slate-600"> — {rows.map((r) => `${r.item} ${fmtQty(r.qty)} ${r.unit}${r.times > 1 ? ` (${r.times}×)` : ""}`).join(", ")}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-500">Nothing issued this month.</p>}
      </section>

      <section>
        <h3 className="mb-2 font-semibold">Entries {itemId || person ? "(filtered)" : ""} · {moves.length}</h3>
        <ul className="space-y-2">
          {moves.map((m) => (
            <li key={m.id} className="rounded-xl border bg-white p-3 text-sm">
              <div className="flex items-center gap-2">
                <b className="flex-1">{m.item}</b>
                <span className={`font-bold ${KIND[m.kind].cls}`}>{m.kind === "in" || (m.kind === "adjust" && m.qty > 0) ? "+" : "−"}{fmtQty(Math.abs(m.qty))} {m.unit}</span>
              </div>
              <div className="text-xs text-slate-600">
                {KIND[m.kind].label}
                {m.taken_by && <> · taken by <b>{m.taken_by}</b></>}
                {m.purpose && <> · {m.purpose}</>}
                {m.vendor && <> · from {m.vendor}</>}
                {m.bill_no && <> · bill {m.bill_no}</>}
                {m.amount != null && <> · ₹{m.amount.toLocaleString("en-IN")}</>}
              </div>
              <div className="text-xs text-slate-400">{m.at} · entered by {m.recorded_by_name}</div>
            </li>
          ))}
          {!moves.length && <li className="rounded-xl border bg-white p-4 text-center text-sm text-slate-500">No entries.</li>}
        </ul>
      </section>
    </main>
  );
}
