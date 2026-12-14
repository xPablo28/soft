"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";

export function SubmitListingButton({
  hostelId,
  status,
  hasPhoto,
  hasRooms,
}: {
  hostelId: string;
  status: string;
  hasPhoto: boolean;
  hasRooms: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const ready = hasPhoto && hasRooms;
  const label =
    status === "approved" ? "Approved" : status === "submitted" ? "Submitted for review" : status === "suspended" ? "Suspended" : "Submit for verification";

  async function submit() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/hostels/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hostel_id: hostelId }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not submit the listing.");
        setPending(false);
        return;
      }
      router.refresh();
      setPending(false);
    } catch {
      setError("Could not reach the server.");
      setPending(false);
    }
  }

  if (status === "approved" || status === "submitted" || status === "suspended") {
    return <span className={`${ui.btnSecondary} cursor-default`}>{label}</span>;
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" className={ui.btn} disabled={pending || !ready} onClick={submit} title={ready ? undefined : "Add a photograph and a room category first"}>
        {pending ? "Submitting…" : label}
      </button>
      {error && <p className="max-w-56 text-right text-[11px] text-danger-ink">{error}</p>}
    </div>
  );
}
