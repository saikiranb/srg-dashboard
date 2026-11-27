"use client";
import { useActionState } from "react";
import { updateStockItem } from "@/app/stock-actions";

export default function StockItemEdit({ id, min, active }: { id: number; min: number; active: boolean }) {
  const [s, a, p] = useActionState(updateStockItem, null);
  return (
    <details className="text-xs [&[open]]:basis-full">
      <summary className="cursor-pointer text-slate-500">Edit</summary>
      <form action={a} className="mt-2 flex flex-wrap items-center gap-2">
        <input type="hidden" name="item_id" value={id} />
        <label className="flex items-center gap-1">Reorder at <input name="min_qty" defaultValue={min} inputMode="decimal" className="w-20 rounded border px-2 py-1" /></label>
        <label className="flex items-center gap-1"><select name="active" defaultValue={active ? "1" : "0"} className="rounded border px-2 py-1">
          <option value="1">In use</option><option value="0">Hide (no longer used)</option></select></label>
        <button disabled={p} className="rounded border px-3 py-1 font-semibold">Save</button>
        {s && ("ok" in s ? <span className="text-emerald-700">{s.ok}</span> : <span className="text-red-600">{s.error}</span>)}
      </form>
    </details>
  );
}
