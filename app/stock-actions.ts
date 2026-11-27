"use server";
import { revalidatePath } from "next/cache";
import { ensureTable, sql } from "@/lib/db";
import { isAdmin } from "@/lib/auth";
import { getStaff } from "@/lib/staff";
import { CATEGORIES, UNITS } from "@/lib/stock";

// Stock register is managed by the Facility Manager or the admin (committee). Every entry records who made it.
async function recorder(): Promise<{ id: number | null; name: string }> {
  const me = await getStaff();
  if (me?.role === "fm") return { id: me.id, name: me.name };
  if (await isAdmin()) return { id: null, name: "Admin" };
  throw new Error("Unauthorized");
}
const text = (fd: FormData, k: string, max: number) =>
  String(fd.get(k) ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
// positive quantity, max 2 decimals (litres / kg)
function qtyOf(v: unknown, allowZero = false): number | null {
  const s = String(v ?? "").trim();
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 || (allowZero && n === 0) ? n : null;
}
function itemIdOf(v: unknown) {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
const done = () => { revalidatePath("/staff/stock"); revalidatePath("/staff/stock/history"); revalidatePath("/staff"); };

export async function addStockItem(_: unknown, fd: FormData) {
  const me = await recorder(); await ensureTable();
  const name = text(fd, "name", 60);
  const unit = UNITS.find((u) => u === fd.get("unit"));
  const category = (Object.keys(CATEGORIES) as (keyof typeof CATEGORIES)[]).find((c) => c === fd.get("category"));
  const min = qtyOf(fd.get("min_qty") || "0", true);
  const opening = qtyOf(fd.get("opening") || "0", true);
  if (!name) return { error: "Item name is required" };
  if (!unit || !category) return { error: "Choose a unit and category" };
  if (min === null || opening === null) return { error: "Enter numbers like 5 or 2.5" };
  const q = sql();
  const [it] = await q`INSERT INTO stock_items (name, unit, category, min_qty) VALUES (${name}, ${unit}, ${category}, ${min})
    ON CONFLICT (name) DO NOTHING RETURNING id`;
  if (!it) return { error: "An item with that name already exists" };
  if (opening > 0)
    await q`INSERT INTO stock_moves (item_id, kind, qty, purpose, recorded_by, recorded_by_name) VALUES (${it.id}, 'in', ${opening}, 'Opening stock', ${me.id}, ${me.name})`;
  done();
  return { ok: `Added ${name}` };
}

export async function updateStockItem(_: unknown, fd: FormData) {
  await recorder();
  const id = itemIdOf(fd.get("item_id"));
  const min = qtyOf(fd.get("min_qty") || "0", true);
  if (!id || min === null) return { error: "Invalid values" };
  await sql()`UPDATE stock_items SET min_qty=${min}, active=${fd.get("active") !== "0"} WHERE id=${id}`;
  done();
  return { ok: "Saved" };
}

// Material received (purchase / donation)
export async function receiveStock(_: unknown, fd: FormData) {
  const me = await recorder();
  const id = itemIdOf(fd.get("item_id"));
  const qty = qtyOf(fd.get("qty"));
  const amountRaw = String(fd.get("amount") ?? "").trim();
  const amount = amountRaw ? qtyOf(amountRaw, true) : null;
  if (!id) return { error: "Choose an item" };
  if (qty === null) return { error: "Enter the quantity received" };
  if (amountRaw && amount === null) return { error: "Amount must be a number" };
  const r = await sql()`INSERT INTO stock_moves (item_id, kind, qty, vendor, bill_no, amount, purpose, recorded_by, recorded_by_name)
    SELECT ${id}, 'in', ${qty}, ${text(fd, "vendor", 80) || null}, ${text(fd, "bill_no", 40) || null}, ${amount},
      ${text(fd, "note", 120) || null}, ${me.id}, ${me.name}
    WHERE EXISTS (SELECT 1 FROM stock_items WHERE id=${id} AND active) RETURNING id`;
  if (!r.length) return { error: "Item not found" };
  done();
  return { ok: `Received ${qty}` };
}

// Material handed out: who took it and for what. Never allows the balance to go below zero.
export async function issueStock(_: unknown, fd: FormData) {
  const me = await recorder();
  const id = itemIdOf(fd.get("item_id"));
  const qty = qtyOf(fd.get("qty"));
  const takenBy = text(fd, "taken_by", 60);
  if (!id) return { error: "Choose an item" };
  if (qty === null) return { error: "Enter the quantity issued" };
  if (!takenBy) return { error: "Who took it? Enter the person's name" };
  const q = sql();
  // lock this item for the transaction so two people issuing at once can't overdraw it
  const [, ins] = await q.transaction([
    q`SELECT pg_advisory_xact_lock(4242, ${id})`,
    q`INSERT INTO stock_moves (item_id, kind, qty, taken_by, purpose, recorded_by, recorded_by_name)
      SELECT ${id}, 'out', ${qty}, ${takenBy}, ${text(fd, "purpose", 120) || null}, ${me.id}, ${me.name}
      WHERE EXISTS (SELECT 1 FROM stock_items WHERE id=${id} AND active)
        AND (SELECT coalesce(sum(CASE kind WHEN 'out' THEN -qty ELSE qty END), 0) FROM stock_moves WHERE item_id=${id}) >= ${qty}
      RETURNING id`,
  ]);
  if (!ins.length) return { error: "Not enough stock for that quantity" };
  done();
  return { ok: `Issued ${qty} to ${takenBy}` };
}

// Physical stock count: records the difference as a correction (with a reason) instead of editing history.
export async function countStock(_: unknown, fd: FormData) {
  const me = await recorder();
  const id = itemIdOf(fd.get("item_id"));
  const counted = qtyOf(fd.get("counted"), true);
  const reason = text(fd, "reason", 120);
  if (!id) return { error: "Choose an item" };
  if (counted === null) return { error: "Enter the quantity actually in the store" };
  if (!reason) return { error: "Give a reason, e.g. Monthly count / damaged / expired" };
  const q = sql();
  const [, ins] = await q.transaction([
    q`SELECT pg_advisory_xact_lock(4242, ${id})`,
    q`INSERT INTO stock_moves (item_id, kind, qty, purpose, recorded_by, recorded_by_name)
      SELECT ${id}, 'adjust', d.diff, ${"Stock count: " + reason}, ${me.id}, ${me.name}
      FROM (SELECT ${counted}::numeric - coalesce(sum(CASE kind WHEN 'out' THEN -qty ELSE qty END), 0) AS diff
            FROM stock_moves WHERE item_id=${id}) d
      WHERE d.diff <> 0 RETURNING qty::float8 AS diff`,
  ]);
  done();
  if (!ins.length) return { ok: "Count matches the register — nothing to correct" };
  const diff = ins[0].diff as number;
  return { ok: `Corrected by ${diff > 0 ? "+" : ""}${diff}` };
}
