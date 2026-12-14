"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";
import { PasswordField } from "./PasswordField";

export function PasswordChangeForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const form = new FormData(event.currentTarget);
    const newPassword = String(form.get("newPassword") ?? "");
    const confirmPassword = String(form.get("confirmPassword") ?? "");
    if (newPassword !== confirmPassword) {
      setError("The passwords do not match.");
      setPending(false);
      return;
    }

    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword, confirmPassword }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not update your password.");
        setPending(false);
        return;
      }
      router.replace(payload.redirect ?? "/admin");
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
      <PasswordField
        id="new-password"
        name="newPassword"
        label="New password"
        autoComplete="new-password"
        minLength={8}
        hint="Use at least 8 characters, including a letter and a number."
      />
      <PasswordField
        id="confirm-new-password"
        name="confirmPassword"
        label="Confirm new password"
        autoComplete="new-password"
        minLength={8}
      />
      <button type="submit" className={`${ui.btn} w-full`} disabled={pending}>
        {pending ? "Updating password…" : "Set new password and continue"}
      </button>
    </form>
  );
}
