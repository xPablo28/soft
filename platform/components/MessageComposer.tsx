"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";

export function MessageComposer({ threadId }: { threadId: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (body.trim().length < 2) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/messages/${threadId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        setError(payload.error ?? "Could not send the message.");
        setPending(false);
        return;
      }
      setBody("");
      setPending(false);
      router.refresh();
    } catch {
      setError("Could not reach the server.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="border border-line bg-surface p-4">
      {error && <div role="alert" className={`${ui.bannerError} mb-3`}>{error}</div>}
      <label htmlFor="message" className="label">Reply</label>
      <textarea
        id="message"
        className={ui.textarea}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        maxLength={4000}
        rows={3}
        placeholder="Write a message"
      />
      <button type="submit" className={`${ui.btn} mt-2`} disabled={pending || body.trim().length < 2}>
        {pending ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
