"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Message = { id: string; sender: "visitor" | "staff"; body: string; created_at: string; author_name?: string | null };
type Line = { phone: string; hours: string; whatsapp: string };

const POLL_MS = 5000;

/**
 * The support desk, floating on every public page.
 *
 * Closed, it is the support line itself: the number, the hours, and one button
 * to start writing. Open, it is a live conversation with the desk that survives
 * a reload (the session is a cookie, not client state) and polls for replies.
 *
 * The number is shown as text and as a tel: link, but replies are screened on
 * the server for contact details, so nobody can move a conversation off-platform
 * by pasting a number into the box.
 */
export function SupportChat({ line, signedInName }: { line: Line; signedInName?: string | null }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [status, setStatus] = useState<"new" | "open" | "closed">("new");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [unread, setUnread] = useState(0);
  const listRef = useRef<HTMLOListElement>(null);
  const seen = useRef<number>(0);

  const merge = useCallback((incoming: Message[]) => {
    setMessages((current) => {
      const byId = new Map(current.map((message) => [message.id, message]));
      for (const message of incoming) byId.set(message.id, message);
      return [...byId.values()].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
    });
    setUnread((count) => count + incoming.filter((message) => message.sender === "staff").length);
  }, []);

  // Load once, then poll while the widget is open.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/chat", { cache: "no-store" });
        if (!response.ok || cancelled) return;
        const payload = await response.json();
        if (cancelled) return;
        setStatus(payload.status ?? "new");
        if (Array.isArray(payload.messages) && payload.messages.length > 0) {
          // The greeting is a constant; keep it separate from stored messages.
          const stored = payload.messages.filter((message: Message) => message.id !== "welcome");
          setMessages((current) => {
            if (current.length === 0) return payload.messages;
            const byId = new Map(current.map((m: Message) => [m.id, m]));
            for (const m of stored) byId.set(m.id, m);
            return [...byId.values()].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
          });
          setUnread((count) => (count === 0 ? 0 : count));
        }
      } catch {
        /* a failed poll is not worth telling the visitor about */
      }
    }

    load();
    const timer = setInterval(load, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [open, merge]);

  // Keep the newest message in view and clear the badge while open.
  useEffect(() => {
    if (!open) return;
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
    setUnread(0);
  }, [messages, open]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const body = text.trim();
    if (body.length < 2) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, name: signedInName ?? undefined }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error ?? "Could not send the message.");
        setPending(false);
        return;
      }
      setText("");
      setStatus(payload.status ?? "open");
      setMessages(payload.messages ?? []);
      setPending(false);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setPending(false);
    }
  }

  return (
    <>
      {/* Launcher: doubles as the support line when closed. */}
      <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2 sm:bottom-6 sm:right-6">
        {!open && (
          <a
            href={`tel:${line.phone}`}
            className="hidden items-center gap-2 border border-line bg-surface px-3 py-2 text-xs font-medium text-ink-800 shadow-[0_10px_30px_-18px_rgb(15_27_45/0.6)] transition hover:border-flame-600 sm:flex"
            aria-label={`Call the support line on ${line.phone}`}
          >
            <PhoneIcon />
            <span>
              Support line <span className="font-semibold text-ink-950">{formatPhone(line.phone)}</span>
            </span>
          </a>
        )}
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="relative inline-flex h-12 items-center gap-2 rounded-full bg-flame-700 px-4 text-sm font-semibold text-white shadow-[0_18px_44px_-16px_rgb(207_68_9/0.85)] transition hover:bg-flame-800"
        >
          {open ? <CloseIcon /> : <ChatIcon />}
          {open ? "Close" : "Chat with us"}
          {!open && unread > 0 && (
            <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink-950 px-1 text-[10px] font-bold text-paper">
              {unread}
            </span>
          )}
        </button>
      </div>

      {open && (
        <section
          aria-label="Support chat"
          className="fixed bottom-20 right-3 z-40 flex max-h-[min(34rem,calc(100dvh-7rem))] w-[min(23rem,calc(100vw-1.5rem))] flex-col border border-line bg-surface shadow-[0_30px_80px_-40px_rgb(10_10_11/0.7)] sm:bottom-24 sm:right-6"
        >
          <header className="border-b border-line bg-paper px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-ink-950">Hostel Ghana support</p>
                <p className="text-[11px] text-ink-500">Live chat · {line.hours}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-flame-800">
                <span className="h-1.5 w-1.5 rounded-full bg-flame-600" aria-hidden="true" />
                Desk
              </span>
            </div>
            <a
              href={`tel:${line.phone}`}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-flame-800 hover:underline"
            >
              <PhoneIcon />
              Call {formatPhone(line.phone)}
            </a>
          </header>

          <ol ref={listRef} className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
            {messages.length === 0 && (
              <li className="border border-line bg-paper px-3 py-2.5 text-sm leading-relaxed text-ink-700">
                Hello, you are through to the Hostel Ghana support desk. Tell us what you need help with and someone
                from the team will reply here.
              </li>
            )}
            {messages.map((message) => (
              <li key={message.id} className={`flex ${message.sender === "visitor" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[88%] border px-3 py-2 ${
                    message.sender === "visitor"
                      ? "border-flame-600/30 bg-flame-50 text-ink-800"
                      : "border-line bg-paper text-ink-800"
                  }`}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-500">
                    {message.sender === "visitor" ? "You" : message.author_name ?? "Support"}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{message.body}</p>
                </div>
              </li>
            ))}
          </ol>

          {status === "closed" ? (
            <div className="border-t border-line p-3.5">
              <p className="text-xs leading-relaxed text-ink-600">
                This conversation is closed. Call the support line on{" "}
                <a href={`tel:${line.phone}`} className="font-semibold text-flame-800 underline underline-offset-2">
                  {formatPhone(line.phone)}
                </a>{" "}
                to continue.
              </p>
            </div>
          ) : (
            <form onSubmit={send} className="border-t border-line p-3">
              {error && (
                <div role="alert" className="mb-2 border border-danger/30 bg-danger-bg px-2.5 py-2 text-[11px] leading-relaxed text-danger-ink">
                  {error}
                </div>
              )}
              <label htmlFor="chat-body" className="sr-only">
                Write a message
              </label>
              <textarea
                id="chat-body"
                rows={2}
                maxLength={2000}
                value={text}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void send(event);
                  }
                }}
                placeholder="Write a message…"
                className="min-h-16 w-full resize-none rounded-sm border border-line-strong bg-surface px-2.5 py-2 text-sm text-ink-900 placeholder:text-ink-400"
              />
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <p className="text-[10px] leading-tight text-ink-500">
                  Phone numbers and emails are blocked here.
                </p>
                <button
                  type="submit"
                  disabled={pending || text.trim().length < 2}
                  className="inline-flex h-8 items-center rounded-sm bg-flame-700 px-3 text-xs font-semibold text-white transition hover:bg-flame-800 disabled:opacity-50"
                >
                  {pending ? "Sending…" : "Send"}
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </>
  );
}

/** 0592502876 → 059 250 2876 */
function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 10) return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  return value;
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path
        d="M6.5 3.5h2l1.5 4-2 1.5a12 12 0 0 0 5 5l1.5-2 4 1.5v2A2.5 2.5 0 0 1 16 18C9.9 17.6 4.4 12.1 4 6a2.5 2.5 0 0 1 2.5-2.5Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M4 5.5h16v10H9l-4 3.5v-3.5H4z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
    </svg>
  );
}
