"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";
import { formatMoney } from "@/lib/money";

export function InviteAmbassadorForm({
  universities,
  rateMinor,
}: {
  universities: { id: string; name: string; short_name: string }[];
  rateMinor: number;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ ref: string; password: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function invite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setError(null);
    setCreated(null);
    try {
      const response = await fetch("/api/admin/ambassadors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: data.get("full_name"),
          email: data.get("email"),
          phone: data.get("phone"),
          university_id: data.get("university_id"),
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not invite the ambassador.");
        setPending(false);
        return;
      }
      setCreated({ ref: payload.ambassador_ref, password: payload.temporary_password });
      form.reset();
      router.refresh();
      setPending(false);
    } catch {
      setError("Could not reach the server.");
      setPending(false);
    }
  }

  return (
    <section className={ui.card}>
      <h2 className={ui.h3}>Invite an ambassador</h2>
      <p className={`${ui.body} mt-1`}>
        The account is created with a one-time password; hand it over in person and ask them to change it. The
        ambassador reference is generated automatically. Commission: {formatMoney(rateMinor)} per completed booking.
      </p>
      {error && <div role="alert" className={`${ui.bannerError} mt-3`}>{error}</div>}
      {created && (
        <div className={`${ui.bannerSuccess} mt-3`}>
          <p className="font-medium">Ambassador created: {created.ref}</p>
          <p className="mt-1 text-xs">One-time password: <span className="font-mono">{created.password}</span></p>
          <p className="mt-1 text-[11px]">This password is shown once. Ask the ambassador to change it immediately.</p>
        </div>
      )}
      <form onSubmit={invite} className="mt-3 space-y-3">
        <div>
          <label htmlFor="full_name" className="label">Full name</label>
          <input id="full_name" name="full_name" className={ui.input} required minLength={3} maxLength={120} />
        </div>
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" name="email" type="email" className={ui.input} required />
        </div>
        <div>
          <label htmlFor="phone" className="label">Phone (optional)</label>
          <input id="phone" name="phone" className={ui.input} placeholder="024 123 4567" />
        </div>
        <div>
          <label htmlFor="university_id" className="label">University</label>
          <select id="university_id" name="university_id" className={ui.input} required>
            <option value="">Choose a university</option>
            {universities.map((university) => (
              <option key={university.id} value={university.id}>{university.short_name} — {university.name}</option>
            ))}
          </select>
        </div>
        <button type="submit" className={`${ui.btn} w-full`} disabled={pending}>
          {pending ? "Inviting…" : "Create ambassador"}
        </button>
      </form>
    </section>
  );
}
