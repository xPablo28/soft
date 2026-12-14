"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";
import { PasswordField } from "./PasswordField";

export function LoginForm({
  staff = false,
  next,
}: {
  staff?: boolean;
  next?: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: data.get("email"),
          password: data.get("password"),
          staff,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Sign-in failed.");
        setPending(false);
        return;
      }
      const target = payload.passwordChangeRequired
        ? "/change-password"
        : next && next.startsWith("/")
          ? next
          : payload.redirect;
      router.replace(target);
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && (
        <div role="alert" className={ui.bannerError}>
          {error}
        </div>
      )}
      <div>
        <label htmlFor="email" className="label">
          Email address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className={ui.input}
          placeholder="you@example.com"
        />
      </div>
      <PasswordField id="password" name="password" />
      <div className="flex items-center justify-between text-sm">
        <a href="/support" className="text-flame-700 hover:underline">
          Trouble signing in?
        </a>
      </div>
      <button type="submit" className={`${ui.btn} w-full`} disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
