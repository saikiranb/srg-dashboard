import { ensureTable, sql } from "@/lib/db";

export const CATEGORIES = { housekeeping: "Housekeeping", electrical: "Electrical", plumbing: "Plumbing", other: "Other" } as const;
export type Category = keyof typeof CATEGORIES;
export const UNITS = ["nos", "litre", "kg", "pack", "pair", "roll", "box", "bottle", "can", "metre"] as const;

export type StockItem = {
  id: number; name: string; unit: string; category: Category; min_qty: number; active: boolean;
  balance: number; last_move: string | null; issued_30d: number;
};
export type StockMove = {
  id: number; item: string; unit: string; kind: "in" | "out" | "adjust"; qty: number;
  taken_by: string | null; purpose: string | null; vendor: string | null; bill_no: string | null; amount: number | null;
  recorded_by_name: string; at: string;
};


export async function getStockItems(includeInactive = false): Promise<StockItem[]> {
  await ensureTable();
  const rows = await sql()`SELECT i.id, i.name, i.unit, i.category, i.min_qty::float8 AS min_qty, i.active,
      coalesce(sum(CASE m.kind WHEN 'out' THEN -m.qty ELSE m.qty END), 0)::float8 AS balance,
      to_char(max(m.created_at) AT TIME ZONE 'Asia/Kolkata', 'DD Mon') AS last_move,
      coalesce(sum(m.qty) FILTER (WHERE m.kind = 'out' AND m.created_at > now() - interval '30 days'), 0)::float8 AS issued_30d
    FROM stock_items i LEFT JOIN stock_moves m ON m.item_id = i.id
    WHERE i.active OR ${includeInactive}
    GROUP BY i.id ORDER BY i.category, i.name`;
  return rows as StockItem[];
}

export const isLow = (i: Pick<StockItem, "balance" | "min_qty">) => i.min_qty > 0 && i.balance <= i.min_qty;

// "YYYY-MM" in IST, validated; defaults to the current month
export function monthOrNow(m?: string | null): string {
  if (m && /^20\d{2}-(0[1-9]|1[0-2])$/.test(m)) return m;
  return new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 7);
}

export async function getMoves(f: { itemId?: number; person?: string; month: string; limit?: number }): Promise<StockMove[]> {
  await ensureTable();
  const person = f.person?.trim() || null;
  const rows = await sql()`SELECT m.id, i.name AS item, i.unit, m.kind, m.qty::float8 AS qty, m.taken_by, m.purpose, m.vendor, m.bill_no,
      m.amount::float8 AS amount, m.recorded_by_name,
      to_char(m.created_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon, HH12:MI AM') AS at
    FROM stock_moves m JOIN stock_items i ON i.id = m.item_id
    WHERE to_char(m.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') = ${f.month}
      AND (${f.itemId ?? null}::int IS NULL OR m.item_id = ${f.itemId ?? null})
      AND (${person}::text IS NULL OR lower(m.taken_by) = lower(${person}))
    ORDER BY m.created_at DESC, m.id DESC LIMIT ${f.limit ?? 500}`;
  return rows as StockMove[];
}

// Who took what in a month
export async function getTakers(month: string) {
  await ensureTable();
  return (await sql()`SELECT m.taken_by AS person, i.name AS item, i.unit, sum(m.qty)::float8 AS qty, count(*)::int AS times
    FROM stock_moves m JOIN stock_items i ON i.id = m.item_id
    WHERE m.kind = 'out' AND to_char(m.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') = ${month}
    GROUP BY m.taken_by, i.name, i.unit ORDER BY lower(m.taken_by), i.name`) as { person: string; item: string; unit: string; qty: number; times: number }[];
}

// Received vs issued per item in a month
export async function getMonthTotals(month: string) {
  await ensureTable();
  return (await sql()`SELECT i.name AS item, i.unit,
      coalesce(sum(m.qty) FILTER (WHERE m.kind = 'in'), 0)::float8 AS received,
      coalesce(sum(m.qty) FILTER (WHERE m.kind = 'out'), 0)::float8 AS issued,
      coalesce(sum(m.qty) FILTER (WHERE m.kind = 'adjust'), 0)::float8 AS adjusted,
      coalesce(sum(m.amount) FILTER (WHERE m.kind = 'in'), 0)::float8 AS spent
    FROM stock_moves m JOIN stock_items i ON i.id = m.item_id
    WHERE to_char(m.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') = ${month}
    GROUP BY i.name, i.unit ORDER BY i.name`) as { item: string; unit: string; received: number; issued: number; adjusted: number; spent: number }[];
}

// Names used before, for the "taken by" suggestions
export async function getKnownTakers(): Promise<string[]> {
  await ensureTable();
  const rows = await sql()`SELECT taken_by FROM stock_moves WHERE taken_by IS NOT NULL AND created_at > now() - interval '180 days'
    GROUP BY taken_by ORDER BY max(created_at) DESC LIMIT 50`;
  return rows.map((r) => r.taken_by as string);
}

export const fmtQty = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ""));
