"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";
import { PasswordField } from "./PasswordField";

type Role = "student" | "manager";

export function RegisterForm({
  initialRole = "student",
  referralCode = "",
}: {
  initialRole?: Role;
  referralCode?: string;
}) {
  const router = useRouter();
  const [role, setRole] = useState<Role>(initialRole);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = event.currentTarget;
    const data = new FormData(form);
    if (data.get("password") !== data.get("confirm")) {
      setError("The two passwords do not match.");
      return;
    }
    if (!data.get("terms")) {
      setError("Please accept the terms and privacy policy to continue.");
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          full_name: data.get("full_name"),
          email: data.get("email"),
          phone: data.get("phone"),
          password: data.get("password"),
          referral_code: data.get("referral_code") || null,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Registration failed.");
        setPending(false);
        return;
      }
      router.replace(payload.redirect);
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {error && (
        <div role="alert" className={ui.bannerError}>
          {error}
        </div>
      )}

      <fieldset>
        <legend className="label">I am creating an account to</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            { value: "student" as Role, title: "Find accommodation", body: "Book a room or reserve one before admission." },
            { value: "manager" as Role, title: "List my hostel", body: "Publish rooms to students and manage reservations." },
          ].map((option) => (
            <label
              key={option.value}
              className={`cursor-pointer border p-3 ${role === option.value ? "border-flame-600 bg-flame-50/50" : "border-line-strong bg-surface"}`}
            >
              <span className="flex items-start gap-2">
                <input
                  type="radio"
                  name="role"
                  value={option.value}
                  checked={role === option.value}
                  onChange={() => setRole(option.value)}
                  className="mt-0.5 accent-flame-700"
                />
                <span>
                  <span className="block text-sm font-semibold text-ink-950">{option.title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-ink-600">{option.body}</span>
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="full_name" className="label">
          {role === "manager" ? "Your name (and hostel business name, if any)" : "Full name"}
        </label>
        <input id="full_name" name="full_name" autoComplete="name" required className={ui.input} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="email" className="label">
            Email address
          </label>
          <input id="email" name="email" type="email" autoComplete="email" required className={ui.input} />
        </div>
        <div>
          <label htmlFor="phone" className="label">
            Mobile number
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            className={ui.input}
            placeholder="024 123 4567"
          />
          <p className="hint">Ghana numbers only. Used for booking coordination, never shown publicly.</p>
        </div>
      </div>

      <PasswordField
        id="password"
        name="password"
        autoComplete="new-password"
        minLength={8}
        hint="At least 8 characters, with a letter and a number."
      />
      <div>
        <label htmlFor="confirm" className="label">
          Confirm password
        </label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required className={ui.input} />
      </div>

      {role === "student" && (
        <div>
          <label htmlFor="referral_code" className="label">
            Referral code <span className="font-normal text-ink-500">(optional)</span>
          </label>
          <input
            id="referral_code"
            name="referral_code"
            defaultValue={referralCode}
            className={`${ui.input} uppercase`}
            placeholder="AMB-ATU-001"
          />
          <p className="hint">Use the code from your campus ambassador if you have one.</p>
        </div>
      )}

      <label className="flex items-start gap-2 text-sm text-ink-700">
        <input type="checkbox" name="terms" className="mt-0.5 accent-flame-700" />
        <span>
          I agree to the{" "}
          <Link href="/legal/terms" className="text-flame-700 underline underline-offset-2">terms</Link> and{" "}
          <Link href="/legal/privacy" className="text-flame-700 underline underline-offset-2">privacy policy</Link>,
          and to the Data Protection Act, 2012 (Act 843).
        </span>
      </label>

      <button type="submit" className={`${ui.btn} w-full`} disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </button>

      <p className="text-xs leading-relaxed text-ink-500">
        Your name and mobile number are visible only to staff, and to a hostel manager once you have a confirmed
        booking with that hostel.
      </p>
    </form>
  );
}
