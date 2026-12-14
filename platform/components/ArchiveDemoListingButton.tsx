"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";

export function ArchiveDemoListingButton({ hostelId, hostelName }: { hostelId: string; hostelName: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function archive() {
    if (!window.confirm(
      `Remove “${hostelName}” from public view? This only archives the demo listing. Any booking, reservation, payment and audit history will be kept.`,
    )) return;

    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/hostels/${hostelId}`, { method: "DELETE" });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not archive this demo listing.");
        setPending(false);
        return;
      }
      router.refresh();
    } catch {
      setError("Could not reach the server.");
      setPending(false);
    }
  }

  return (
    <div>
      <button type="button" className={ui.btnDanger} onClick={archive} disabled={pending}>
        {pending ? "Archiving…" : "Remove demo listing"}
      </button>
      {error && <p role="alert" className="mt-2 text-xs text-danger-ink">{error}</p>}
    </div>
  );
}
