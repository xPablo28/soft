"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";

type Setting = { key: string; value: string; description: string | null; updated_at: string };

const GROUPS: { title: string; keys: string[]; hint: string }[] = [
  { title: "Reservation packages", keys: ["reservation_packages"], hint: "Prices in pesewas. Each package needs label, days, amount_minor, platform_share_minor, manager_compensation_minor and recommended." },
  { title: "Reservation policy", keys: ["reservation_policy"], hint: "Shown to students before payment. Quote legal review before changing cancellation terms." },
  { title: "Commission and fees", keys: ["accommodation_commission_rate", "ambassador_commission", "payment_processing_fee"], hint: "Basis points: 1000 = 10%. Amounts in pesewas." },
  { title: "Brand", keys: ["brand"], hint: "Name and support email shown across the platform." },
];

export function SettingsEditor({ settings }: { settings: Setting[] }) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(settings.map((setting) => [setting.key, setting.value])),
  );
  const [state, setState] = useState<Record<string, "idle" | "saving" | "saved" | "error">>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function save(key: string) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(values[key]);
    } catch {
      setErrors((current) => ({ ...current, [key]: "That is not valid JSON." }));
      setState((current) => ({ ...current, [key]: "error" }));
      return;
    }
    setState((current) => ({ ...current, [key]: "saving" }));
    setErrors((current) => ({ ...current, [key]: "" }));
    try {
      const response = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, value: parsed }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setErrors((current) => ({ ...current, [key]: payload.error ?? "Could not save." }));
        setState((current) => ({ ...current, [key]: "error" }));
        return;
      }
      setState((current) => ({ ...current, [key]: "saved" }));
      router.refresh();
    } catch {
      setErrors((current) => ({ ...current, [key]: "Could not reach the server." }));
      setState((current) => ({ ...current, [key]: "error" }));
    }
  }

  return (
    <div className="space-y-6">
      {GROUPS.map((group) => {
        const items = settings.filter((setting) => group.keys.includes(setting.key));
        if (items.length === 0) return null;
        return (
          <section key={group.title} className={ui.card}>
            <h2 className={ui.h2}>{group.title}</h2>
            <p className={`${ui.body} mt-1`}>{group.hint}</p>
            <div className="mt-3 space-y-4">
              {items.map((setting) => (
                <div key={setting.key} className="border-t border-line pt-3 first:border-0 first:pt-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-mono text-xs font-medium text-ink-900">{setting.key}</p>
                    <span className="text-[11px] text-ink-400">
                      {state[setting.key] === "saved" ? "Saved" : state[setting.key] === "saving" ? "Saving…" : null}
                    </span>
                  </div>
                  {setting.description && <p className="text-[11px] text-ink-500">{setting.description}</p>}
                  <textarea
                    className={`${ui.textarea} mt-2 font-mono text-xs`}
                    rows={Math.min(12, Math.max(4, values[setting.key].split("\n").length))}
                    value={values[setting.key]}
                    onChange={(event) => {
                      const next = event.target.value;
                      setValues((current) => ({ ...current, [setting.key]: next }));
                      setState((current) => ({ ...current, [setting.key]: "idle" }));
                    }}
                    spellCheck={false}
                  />
                  {errors[setting.key] && <p className="mt-1 text-xs text-danger-ink">{errors[setting.key]}</p>}
                  <button type="button" className={`${ui.btnSmall} mt-2`} onClick={() => save(setting.key)} disabled={state[setting.key] === "saving"}>
                    Save {setting.key}
                  </button>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
