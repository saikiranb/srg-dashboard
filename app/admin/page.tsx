import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/staff";
import { getTasks } from "@/lib/db";
import { getStaffList, getActiveSessions } from "@/lib/service";
import AdminSessions from "@/components/AdminSessions";
import AutoRefresh from "@/components/AutoRefresh";
import AdminStaff from "@/components/AdminStaff";
import { isAdmin } from "@/lib/auth";
import { logoutAction } from "@/app/actions";
import AdminTasks from "@/components/AdminTasks";
import SocietyHeader from "@/components/SocietyHeader";
import LoginForm from "@/components/LoginForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin · Apartment Tasks", robots: { index: false, follow: false } };

export default async function Admin() {
  const admin = await isAdmin();
  if (!admin && (await getStaff())) redirect("/staff");
  return (
    <main className="mx-auto w-full min-w-0 max-w-3xl px-4 py-6">
      <SocietyHeader right={
        <div className="flex gap-4">
          <Link href="/staff/residents" className="underline text-slate-500">Residents</Link>
          <Link href="/staff/stock" className="underline text-slate-500">Stock</Link>
          <Link href="/" className="underline text-slate-500">View site</Link>
          {admin && <form action={logoutAction}><button className="underline text-slate-500">Log out</button></form>}
        </div>
      } />
      <h2 className="text-lg font-bold uppercase tracking-wide text-center mb-5">Admin</h2>
      {admin ? (
        <div className="space-y-8">
          <AdminSessions sessions={await getActiveSessions()} />
          <AdminStaff staff={await getStaffList()} />
          <AutoRefresh seconds={30} />
          <AdminTasks tasks={await getTasks()} />
        </div>
      ) : <LoginForm />}
    </main>
  );
}
