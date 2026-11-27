import { isAdmin } from "@/lib/auth";
import { getStaff } from "@/lib/staff";
import { getMoves, monthOrNow } from "@/lib/stock";

// CSV of the month's stock entries (FM / admin only)
export async function GET(req: Request) {
  if (!(await isAdmin()) && (await getStaff())?.role !== "fm") return new Response("Not found", { status: 404 });
  const month = monthOrNow(new URL(req.url).searchParams.get("month"));
  const moves = await getMoves({ month, limit: 5000 });
  // quote every cell; prefix formula-like values so Excel can't execute them (CSV injection)
  const cell = (v: unknown) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const kind = { in: "Received", out: "Issued", adjust: "Count correction" } as const;
  const lines = [
    ["Date", "Item", "Type", "Quantity", "Unit", "Taken by", "Purpose / note", "Vendor", "Bill no", "Amount", "Entered by"].map(cell).join(","),
    ...[...moves].reverse().map((m) => [m.at, m.item, kind[m.kind], m.qty, m.unit, m.taken_by, m.purpose, m.vendor, m.bill_no, m.amount, m.recorded_by_name].map(cell).join(",")),
  ];
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="stock-${month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
