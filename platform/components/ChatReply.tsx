"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";

/** Staff side of a live-chat conversation. */
export function ChatReply({ sessionId, status }: { sessionId: string; status: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (message.trim().length < 2) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/chat/${sessionId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reply", message }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error ?? "Could not send the reply.");
        setPending(false);
        return;
      }
      setMessage("");
      setPending(false);
      router.refresh();
    } catch {
      setError("Could not reach the server.");
      setPending(false);
    }
  }

  async function setStatus(action: "close" | "reopen") {
    setPending(true);
    await fetch(`/api/admin/chat/${sessionId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    }).catch(() => undefined);
    setPending(false);
    router.refresh();
  }

  if (status === "closed") {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-ink-500">This conversation is closed. The visitor can start a new one.</p>
        <button type="button" onClick={() => setStatus("reopen")} className={ui.btnSmall} disabled={pending}>
          Reopen
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={send}>
      {error && (
        <div role="alert" className={`${ui.bannerError} mb-2`}>
          {error}
        </div>
      )}
      <label htmlFor="chat-reply" className="label">
        Reply to the visitor
      </label>
      <textarea
        id="chat-reply"
        className={ui.textarea}
        rows={3}
        maxLength={2000}
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        placeholder="Answer here. Phone numbers and email addresses are blocked automatically."
      />
      <div className="mt-2 flex items-center gap-2">
        <button type="submit" className={ui.btn} disabled={pending || message.trim().length < 2}>
          {pending ? "Sending…" : "Send reply"}
        </button>
        <button type="button" className={ui.btnGhost} onClick={() => setStatus("close")} disabled={pending}>
          Close conversation
        </button>
      </div>
    </form>
  );
}
