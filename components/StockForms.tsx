"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { addStockItem, countStock, issueStock, receiveStock } from "@/app/stock-actions";
import type { StockItem } from "@/lib/stock";

type Tab = "issue" | "receive" | "count" | "new";
const TABS: { v: Tab; label: string }[] = [
  { v: "issue", label: "➖ Issue" }, { v: "receive", label: "➕ Receive" }, { v: "count", label: "🔢 Stock count" }, { v: "new", label: "🆕 New item" },
];
const inp = "w-full rounded-lg border bg-white px-3 py-2 text-base";
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

function Msg({ s }: { s: { ok?: string; error?: string } | null }) {
  if (!s) return null;
  return s.error ? <p role="alert" className="text-sm text-red-600">{s.error}</p> : <p role="status" className="text-sm font-medium text-emerald-700">{s.ok}</p>;
}

function ItemSelect({ items, value, onChange }: { items: StockItem[]; value: string; onChange: (v: string) => void }) {
  return (
    <select name="item_id" required value={value} onChange={(e) => onChange(e.target.value)} className={inp}>
      <option value="" disabled>Choose item…</option>
      {items.map((i) => <option key={i.id} value={i.id}>{i.name} — {fmt(i.balance)} {i.unit} in stock</option>)}
    </select>
  );
}

function useResetOnOk(state: unknown, form: React.RefObject<HTMLFormElement | null>) {
  useEffect(() => { if (state && typeof state === "object" && "ok" in state) form.current?.reset(); }, [state, form]);
}

export default function StockForms({ items, takers }: { items: StockItem[]; takers: string[] }) {
  const [tab, setTab] = useState<Tab>("issue");
  const [item, setItem] = useState("");
  const [issue, issueA, issueP] = useActionState(issueStock, null);
  const [recv, recvA, recvP] = useActionState(receiveStock, null);
  const [count, countA, countP] = useActionState(countStock, null);
  const [add, addA, addP] = useActionState(addStockItem, null);
  const fIssue = useRef<HTMLFormElement>(null), fRecv = useRef<HTMLFormElement>(null), fCount = useRef<HTMLFormElement>(null), fAdd = useRef<HTMLFormElement>(null);
  useResetOnOk(issue, fIssue); useResetOnOk(recv, fRecv); useResetOnOk(count, fCount); useResetOnOk(add, fAdd);
  const sel = items.find((i) => String(i.id) === item);
  const btn = "w-full rounded-lg bg-slate-900 py-3 font-semibold text-white disabled:opacity-50";

  return (
    <section className="mb-6 rounded-2xl border bg-white p-4">
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist">
        {TABS.map((t) => (
          <button key={t.v} type="button" role="tab" aria-selected={tab === t.v} onClick={() => setTab(t.v)}
            className={`rounded-lg border px-2 py-2 text-sm font-semibold ${tab === t.v ? "bg-slate-900 text-white" : "bg-white"}`}>{t.label}</button>
        ))}
      </div>

      {tab === "issue" && (
        <form ref={fIssue} action={issueA} className="space-y-3">
          <ItemSelect items={items} value={item} onChange={setItem} />
          <div className="flex items-center gap-2">
            <input name="qty" required inputMode="decimal" placeholder="Quantity" className={inp} />
            <span className="w-16 shrink-0 text-sm text-slate-500">{sel?.unit ?? ""}</span>
          </div>
          <input name="taken_by" required maxLength={60} list="stock-takers" placeholder="Taken by (name)" className={inp} />
          <datalist id="stock-takers">{takers.map((t) => <option key={t} value={t} />)}</datalist>
          <input name="purpose" maxLength={120} placeholder="For what / where (e.g. B block corridors)" className={inp} />
          <Msg s={issue} />
          <button disabled={issueP} className={btn}>{issueP ? "Saving…" : "Issue"}</button>
        </form>
      )}

      {tab === "receive" && (
        <form ref={fRecv} action={recvA} className="space-y-3">
          <ItemSelect items={items} value={item} onChange={setItem} />
          <div className="flex items-center gap-2">
            <input name="qty" required inputMode="decimal" placeholder="Quantity received" className={inp} />
            <span className="w-16 shrink-0 text-sm text-slate-500">{sel?.unit ?? ""}</span>
          </div>
          <input name="vendor" maxLength={80} placeholder="Vendor / shop (optional)" className={inp} />
          <div className="grid grid-cols-2 gap-2">
            <input name="bill_no" maxLength={40} placeholder="Bill no. (optional)" className={inp} />
            <input name="amount" inputMode="decimal" placeholder="Amount ₹ (optional)" className={inp} />
          </div>
          <input name="note" maxLength={120} placeholder="Note (optional)" className={inp} />
          <Msg s={recv} />
          <button disabled={recvP} className={btn}>{recvP ? "Saving…" : "Add to stock"}</button>
        </form>
      )}

      {tab === "count" && (
        <form ref={fCount} action={countA} className="space-y-3">
          <p className="text-xs text-slate-500">Count what is physically in the store. The difference is recorded as a correction — history is never edited.</p>
          <ItemSelect items={items} value={item} onChange={setItem} />
          <div className="flex items-center gap-2">
            <input name="counted" required inputMode="decimal" placeholder="Actual quantity in store" className={inp} />
            <span className="w-16 shrink-0 text-sm text-slate-500">{sel?.unit ?? ""}</span>
          </div>
          <input name="reason" required maxLength={100} placeholder="Reason (monthly count / damaged / expired…)" className={inp} />
          <Msg s={count} />
          <button disabled={countP} className={btn}>{countP ? "Saving…" : "Save count"}</button>
        </form>
      )}

      {tab === "new" && (
        <form ref={fAdd} action={addA} className="space-y-3">
          <input name="name" required maxLength={60} placeholder="Item name (e.g. Phenyl)" className={inp} />
          <div className="grid grid-cols-2 gap-2">
            <select name="unit" required defaultValue="" className={inp}>
              <option value="" disabled>Unit…</option>
              {["nos", "litre", "kg", "pack", "pair", "roll", "box", "bottle", "can", "metre"].map((u) => <option key={u}>{u}</option>)}
            </select>
            <select name="category" required defaultValue="housekeeping" className={inp}>
              <option value="housekeeping">Housekeeping</option><option value="electrical">Electrical</option>
              <option value="plumbing">Plumbing</option><option value="other">Other</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input name="opening" inputMode="decimal" placeholder="Opening stock" className={inp} />
            <input name="min_qty" inputMode="decimal" placeholder="Reorder at (min)" className={inp} />
          </div>
          <Msg s={add} />
          <button disabled={addP} className={btn}>{addP ? "Saving…" : "Add item"}</button>
        </form>
      )}
    </section>
  );
}
