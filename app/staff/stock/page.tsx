import Link from "next/link";
import SocietyHeader from "@/components/SocietyHeader";
import StockForms from "@/components/StockForms";
import StockItemEdit from "@/components/StockItemEdit";
import { requireStockAccess } from "@/lib/stock-guard";
import { CATEGORIES, fmtQty, getKnownTakers, getStockItems, isLow, monthOrNow, type Category } from "@/lib/stock";

export const dynamic = "force-dynamic";
export const metadata = { title: "Stock register · Sri Ram Garden", robots: { index: false, follow: false } };

export default async function Stock() {
  const { admin } = await requireStockAccess();
  const [all, takers] = await Promise.all([getStockItems(true), getKnownTakers()]);
  const items = all.filter((i) => i.active);
  const low = items.filter(isLow);
  const month = monthOrNow();
  return (
    <main className="mx-auto w-full min-w-0 max-w-3xl px-4 py-6">
      <SocietyHeader right={admin ? <Link href="/admin" className="underline text-slate-500">Admin</Link> : undefined} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 className="flex-1 text-lg font-bold uppercase tracking-wide">Stock register</h2>
        <Link href="/staff/stock/history" className="rounded-lg border bg-white px-3 py-1.5 text-sm font-semibold">📒 History &amp; reports</Link>
        <a href={`/staff/stock/export?month=${month}`} className="rounded-lg border bg-white px-3 py-1.5 text-sm font-semibold">⬇ CSV</a>
      </div>
      {low.length > 0 && (
        <div role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <b>⚠ Low stock ({low.length}):</b> {low.map((i) => `${i.name} (${fmtQty(i.balance)} ${i.unit})`).join(", ")}
        </div>
      )}
      <StockForms items={items} takers={takers} />
      {(Object.keys(CATEGORIES) as Category[]).map((c) => {
        const list = all.filter((i) => i.category === c && (i.active || i.balance !== 0));
        if (!list.length) return null;
        return (
          <section key={c} className="mb-6">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{CATEGORIES[c]}</h3>
            <ul className="grid gap-2 sm:grid-cols-2">
              {list.map((i) => (
                <li key={i.id} className={`rounded-xl border bg-white p-3 ${isLow(i) ? "border-red-300" : ""} ${i.active ? "" : "opacity-60"}`}>
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">{i.name}{!i.active && " (hidden)"}</div>
                      <div className="text-xs text-slate-500">
                        Used last 30 days: {fmtQty(i.issued_30d)} {i.unit}{i.min_qty > 0 && ` · reorder at ${fmtQty(i.min_qty)}`}{i.last_move && ` · last entry ${i.last_move}`}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className={`text-xl font-bold ${isLow(i) ? "text-red-600" : ""}`}>{fmtQty(i.balance)}</div>
                      <div className="text-xs text-slate-500">{i.unit}</div>
                    </div>
                  </div>
                  <div className="mt-1 flex flex-wrap items-start gap-x-3 gap-y-1 text-xs">
                    {isLow(i) && <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700">Low — reorder</span>}
                    <Link href={`/staff/stock/history?item=${i.id}`} className="text-slate-600 underline">History</Link>
                    <StockItemEdit id={i.id} min={i.min_qty} active={i.active} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {!all.length && <p className="rounded-xl border bg-white p-4 text-center text-sm text-slate-500">No items yet — add one with “New item”.</p>}
    </main>
  );
}
