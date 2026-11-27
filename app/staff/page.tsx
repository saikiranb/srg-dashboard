import { getQueue, getEngagements } from "@/lib/service";
import BusyBanner from "@/components/BusyBanner";
import CommonWorkPanel from "@/components/CommonWorkPanel";
import { getStockItems, isLow } from "@/lib/stock";
import { getStaff, kindsFor, ROLE_LABEL } from "@/lib/staff";
import { staffLogoutAction } from "@/app/service-actions";
import SocietyHeader from "@/components/SocietyHeader";
import StaffLogin from "@/components/StaffLogin";
import RaiseRequest from "@/components/RaiseRequest";
import QueueSection from "@/components/QueueList";
import AutoRefresh from "@/components/AutoRefresh";
import AlertsPanel from "@/components/AlertsPanel";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Staff · Sri Ram Garden", robots: { index: false, follow: false } };

export default async function Staff() {
  const me = await getStaff();
  if (!me) {
    return (<main className="mx-auto w-full min-w-0 max-w-3xl px-4 py-6"><SocietyHeader /><StaffLogin /></main>);
  }
  const [reqs, busy] = await Promise.all([
    getQueue({ staffId: me.id, showWho: true }).catch(() => []),
    getEngagements().catch(() => []),
  ]);
  return (
    <main className="mx-auto w-full min-w-0 max-w-3xl px-4 py-6">
      <SocietyHeader />
      <div className="mb-5 flex items-center gap-3 text-sm">
        <div className="flex-1"><b>{me.name}</b> · {ROLE_LABEL[me.role]}</div>
        {me.role === "fm" && <><Link href="/staff/residents" className="underline">Residents</Link><Link href="/staff/analytics" className="underline">Analytics</Link></>}
        <form action={staffLogoutAction}><button className="underline text-slate-500">Log out</button></form>
      </div>
      <AlertsPanel
        latestId={Math.max(0, ...reqs.filter((r) => r.status === "Open" && kindsFor(me.role).includes(r.kind)).map((r) => r.id))}
        count={reqs.filter((r) => r.status === "Open" && kindsFor(me.role).includes(r.kind)).length} />
      {me.role === "fm" ? (
        <>
          {await (async () => {
            const low = (await getStockItems().catch(() => [])).filter(isLow);
            return low.length ? (
              <Link href="/staff/stock" className="mb-6 block rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">
                ⚠ <b>{low.length} stock item{low.length > 1 ? "s" : ""} low:</b> {low.slice(0, 5).map((i) => i.name).join(", ")}{low.length > 5 ? "…" : ""} — open Stock register
              </Link>
            ) : null;
          })()}
          <CommonWorkPanel engagements={busy} />
          <RaiseRequest allowed={["electrician", "plumber"]} />
          <QueueSection kind="electrician" reqs={reqs} mode="fm" />
          <QueueSection kind="plumber" reqs={reqs} mode="fm" />
        </>
      ) : (
        <>
          <BusyBanner items={busy.filter((e) => kindsFor(me.role).includes(e.kind))} />
          <RaiseRequest allowed={kindsFor(me.role)} />
          {kindsFor(me.role).map((k) => <QueueSection key={k} kind={k} reqs={reqs} mode={me.role as "electrician" | "plumber" | "technician"} />)}
        </>
      )}
      <AutoRefresh seconds={15} />
    </main>
  );
}
