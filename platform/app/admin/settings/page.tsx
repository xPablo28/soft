import { requireAdmin } from "@/lib/auth";
import { listSettings, getReservationPackages } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { SettingsEditor } from "@/components/SettingsEditor";
import { formatMoney } from "@/lib/money";
import { formatDateTime, ui } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  await requireAdmin();
  const [settings, packages] = await Promise.all([listSettings(), getReservationPackages()]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Configuration"
        title="Platform settings"
        description="Prices, commission rates and policy text are read from the database by every transaction. Changing a price affects new payments only; existing reservations keep the amount that was paid."
      />

      <section className={ui.card}>
        <h2 className={ui.h2}>Reservation packages</h2>
        <p className={`${ui.body} mt-1`}>
          Students see only the label, the price and the recommended badge. The platform share and manager compensation
          are internal and never rendered on student or manager screens.
        </p>
        <table className={`${ui.table} mt-3`}>
          <thead>
            <tr>
              <th className={ui.th}>Package</th>
              <th className={ui.th}>Days</th>
              <th className={ui.th}>Student pays</th>
              <th className={ui.th}>Platform share</th>
              <th className={ui.th}>Manager compensation</th>
              <th className={ui.th}>Recommended</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(packages).map(([code, pkg]) => (
              <tr key={code}>
                <td className={ui.td}>{pkg.label}<span className="block font-mono text-[10px] text-ink-400">{code}</span></td>
                <td className={ui.td}>{pkg.days}</td>
                <td className={ui.td}>{formatMoney(pkg.amount_minor)}</td>
                <td className={ui.td}>{formatMoney(pkg.platform_share_minor)}</td>
                <td className={ui.td}>{formatMoney(pkg.manager_compensation_minor)}</td>
                <td className={ui.td}>{pkg.recommended ? "Yes" : "No"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <SettingsEditor
        settings={settings.map((setting) => ({
          key: setting.key,
          value: JSON.stringify(setting.value, null, 2),
          description: setting.description,
          updated_at: setting.updated_at,
        }))}
      />

      <section className={ui.card}>
        <h2 className={ui.h2}>Operational notes</h2>
        <ul className="mt-2 space-y-1.5 text-sm text-ink-700">
          <li>Paystack keys are environment variables and are not editable in the browser. A payments provider cannot be shown as active until keys are configured.</li>
          <li>Brand name and support email are stored in the <code className="font-mono text-xs">brand</code> setting.</li>
          <li>The ambassador rate applies to commissions created from now on. Already recorded commissions keep their amount.</li>
          <li>Payment processing fees are an internal accounting estimate and must be reconciled with provider statements.</li>
        </ul>
        <p className="mt-2 text-[11px] text-ink-500">
          Last setting change: {settings.length > 0 ? formatDateTime(settings.map((setting) => setting.updated_at).sort().at(-1) ?? settings[0].updated_at) : "—"}
        </p>
      </section>
    </div>
  );
}
