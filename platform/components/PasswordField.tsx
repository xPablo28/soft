"use client";

import { useState } from "react";

/** Password input with a reveal toggle. Keeps the markup identical everywhere. */
export function PasswordField({
  id,
  name,
  autoComplete = "current-password",
  required = true,
  minLength,
  hint,
  label = "Password",
}: {
  id: string;
  name: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  hint?: string;
  label?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required={required}
          minLength={minLength}
          className="field pr-16"
        />
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          className="absolute inset-y-0 right-0 px-3 text-xs font-medium text-ink-600 hover:text-ink-900"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}
