"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";

export function AmbassadorCommissionActions({ commissionId, status }: { commissionId: string; status: string }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function act(action: "approve" | "pay" | "void") {
    if (action === "pay" && reference.trim().length < 4) {
      setError("Record the transfer reference.");
      return;
    }
    setPending(action);
    setError(null);
    try {
      const response = await fetch(`/api/admin/ambassadors/commissions/${commissionId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reference: reference.trim() }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not update the commission.");
        setPending(null);
        return;
      }
      router.refresh();
      setPending(null);
    } catch {
      setError("Could not reach the server.");
      setPending(null);
    }
  }

  if (status === "paid" || status === "void") {
    return <span className="text-xs text-ink-400">{status}</span>;
  }

  return (
    <div className="space-y-1">
      {error && <p className="text-[11px] text-danger-ink">{error}</p>}
      {status === "pending" && (
        <button type="button" className={ui.btnSmall} onClick={() => act("approve")} disabled={pending !== null}>
          {pending === "approve" ? "Approving…" : "Approve"}
        </button>
      )}
      {status === "approved" && (
        <div className="flex gap-1">
          <input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Ref" className="field h-8 w-24 text-xs" />
          <button type="button" className={ui.btnSmall} onClick={() => act("pay")} disabled={pending !== null}>
            {pending === "pay" ? "…" : "Mark paid"}
          </button>
        </div>
      )}
      <button type="button" className="block text-[11px] text-danger-ink underline underline-offset-2" onClick={() => act("void")} disabled={pending !== null}>
        Void
      </button>
    </div>
  );
}
