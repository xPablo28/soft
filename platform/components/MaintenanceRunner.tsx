"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";

type Report = {
  holdsReleased: number;
  reservationsExpired: number;
  paymentsReconciled: number;
  reservationsMarkedReady: number;
  expiringRemindersSent: number;
  stalePaymentsAbandoned: number;
  compensationActivated: number;
  errors: string[];
};

export function MaintenanceRunner() {
  const router = useRouter();
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/maintenance", { method: "POST" });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "The maintenance run failed.");
        setPending(false);
        return;
      }
      setReport(payload.report as Report);
      router.refresh();
      setPending(false);
    } catch {
      setError("Could not reach the server.");
      setPending(false);
    }
  }

  return (
    <section className={ui.card}>
      <h2 className={ui.h2}>Run now</h2>
      <p className={`${ui.body} mt-1`}>
        On a local or preview deployment without a scheduler, run the job from here. Actions taken are recorded in the
        notification and audit records.
      </p>
      {error && <div role="alert" className={`${ui.bannerError} mt-3`}>{error}</div>}
      {report && (
        <table className={`${ui.table} mt-3`}>
          <tbody>
            <tr><td className={ui.td}>Holds released</td><td className={ui.td}>{report.holdsReleased}</td></tr>
            <tr><td className={ui.td}>Bookings abandoned</td><td className={ui.td}>{report.stalePaymentsAbandoned}</td></tr>
            <tr><td className={ui.td}>Reservations expired</td><td className={ui.td}>{report.reservationsExpired}</td></tr>
            <tr><td className={ui.td}>Reservations marked ready/active</td><td className={ui.td}>{report.reservationsMarkedReady}</td></tr>
            <tr><td className={ui.td}>Expiry reminders sent</td><td className={ui.td}>{report.expiringRemindersSent}</td></tr>
            <tr><td className={ui.td}>Payments reconciled</td><td className={ui.td}>{report.paymentsReconciled}</td></tr>
            <tr><td className={ui.td}>Compensations unlocked</td><td className={ui.td}>{report.compensationActivated}</td></tr>
            {report.errors.length > 0 && (
              <tr><td className={ui.td}>Errors</td><td className={ui.td}><ul className="list-disc pl-4 text-xs">{report.errors.map((item) => <li key={item}>{item}</li>)}</ul></td></tr>
            )}
          </tbody>
        </table>
      )}
      <button type="button" className={`${ui.btn} mt-3`} onClick={run} disabled={pending}>
        {pending ? "Running…" : "Run maintenance now"}
      </button>
    </section>
  );
}
