"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Message = { id: string; sender: "visitor" | "staff"; body: string; created_at: string; author_name?: string | null };
type Line = { phone: string; hours: string; whatsapp: string };

const POLL_MS = 5000;

/**
 * A persistent way to reach the support desk from every public page.
 *
 * Visitors can open a live conversation or call directly. Open chats survive a
 * reload (the session is a cookie, not client state) and poll for staff replies.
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
      <div className="site-support-dock">
        {!open && (
          <a
            href={`tel:${line.phone}`}
            className="site-support-call"
            aria-label={`Call the support line on ${line.phone}`}
          >
            <PhoneIcon />
            <span>Call support <strong>{formatPhone(line.phone)}</strong></span>
          </a>
        )}
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-label={open ? "Close support chat" : "Open support chat"}
          className="site-support-launch"
        >
          <span className="site-support-launch-icon">{open ? <CloseIcon /> : <ChatIcon />}</span>
          <span className="site-support-launch-copy">
            <span>{open ? "Close this window" : "Need a hand?"}</span>
            <strong>{open ? "Support chat" : "Chat with our team"}</strong>
          </span>
          {!open && unread > 0 && <span className="site-support-unread">{unread}</span>}
        </button>
      </div>

      {open && (
        <section
          aria-label="Support chat"
          className="site-chat-panel"
        >
          <header className="site-chat-header">
            <div className="site-chat-header-top">
              <div>
                <p className="site-chat-title">Hostel Ghana support</p>
                <p className="site-chat-hours">Chat with us · {line.hours}</p>
              </div>
              <span className="site-chat-status"><span aria-hidden="true" />Here to help</span>
            </div>
            <a
              href={`tel:${line.phone}`}
              className="site-chat-call"
            >
              <PhoneIcon />
              Call {formatPhone(line.phone)}
            </a>
          </header>

          <ol ref={listRef} className="site-chat-messages">
            {messages.length === 0 && (
              <li className="site-chat-welcome">
                Hello, you are through to the Hostel Ghana support desk. Tell us what you need help with and someone
                from the team will reply here.
              </li>
            )}
            {messages.map((message) => (
              <li key={message.id} className={`flex ${message.sender === "visitor" ? "justify-end" : "justify-start"}`}>
                <div className={`site-chat-bubble ${message.sender === "visitor" ? "site-chat-bubble-visitor" : "site-chat-bubble-staff"}`}>
                  <p className="site-chat-sender">
                    {message.sender === "visitor" ? "You" : message.author_name ?? "Support"}
                  </p>
                  <p className="site-chat-body">{message.body}</p>
                </div>
              </li>
            ))}
          </ol>

          {status === "closed" ? (
            <div className="site-chat-closed">
              <p>
                This conversation is closed. Call the support line on{" "}
                <a href={`tel:${line.phone}`}>
                  {formatPhone(line.phone)}
                </a>{" "}
                to continue.
              </p>
            </div>
          ) : (
            <form onSubmit={send} className="site-chat-form">
              {error && (
                <div role="alert" className="site-chat-error">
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
                className="site-chat-textarea"
              />
              <div className="site-chat-form-footer">
                <p>Phone numbers and emails are blocked here.</p>
                <button
                  type="submit"
                  disabled={pending || text.trim().length < 2}
                  className="site-chat-send"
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
