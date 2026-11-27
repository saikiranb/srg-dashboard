import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import { getStaff } from "@/lib/staff";

// Stock pages: Facility Manager or admin only
export async function requireStockAccess() {
  const admin = await isAdmin();
  const me = await getStaff();
  if (!admin && me?.role !== "fm") redirect("/staff");
  return { admin, me };
}
