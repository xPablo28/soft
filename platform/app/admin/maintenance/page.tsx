import { requireAdmin } from "@/lib/auth";
import { maintenanceSnapshot } from "@/lib/maintenance";
import { PageHeader } from "@/components/ui";
import { MaintenanceRunner } from "@/components/MaintenanceRunner";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Maintenance" };

export default async function AdminMaintenancePage() {
  await requireAdmin();
  const snapshot = await maintenanceSnapshot();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operations"
        title="Scheduled maintenance"
        description="Releases expired payment holds, closes reservations past their expiry date, reminds students before a reservation expires, reconciles pending payments and unlocks manager compensation for honoured one-month reservations."
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Expired holds</p><p className="mt-1 text-xl font-semibold">{snapshot.expiredHolds}</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Bookings to abandon</p><p className="mt-1 text-xl font-semibold">{snapshot.abandonedBookings}</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Reservations past expiry</p><p className="mt-1 text-xl font-semibold">{snapshot.expiredReservations}</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Reservations now ready</p><p className="mt-1 text-xl font-semibold">{snapshot.readyReservations}</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Pending payments</p><p className="mt-1 text-xl font-semibold">{snapshot.pendingPayments}</p></div>
        <div className={ui.cardTight}><p className="text-xs text-ink-500">Paid but unverified</p><p className="mt-1 text-xl font-semibold">{snapshot.unverifiedPaid}</p></div>
      </div>
      <MaintenanceRunner />
      <section className={ui.card}>
        <h2 className={ui.h2}>Scheduling</h2>
        <p className={`${ui.body} mt-1`}>
          Point a scheduler at <code className="font-mono text-xs">GET /api/cron/maintenance</code> with{" "}
          <code className="font-mono text-xs">Authorization: Bearer $CRON_SECRET</code>. Every ten minutes is enough;
          the job is idempotent. On Vercel, add a cron entry in <code className="font-mono text-xs">vercel.json</code>.
        </p>
      </section>
    </div>
  );
}
