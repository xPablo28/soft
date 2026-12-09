"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";

export function HomeSearch({ universities }: { universities: { id: string; name: string; city: string }[] }) {
  const router = useRouter();
  const [universityId, setUniversityId] = useState("");
  const [mode, setMode] = useState<"book" | "reserve">("book");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (universityId) params.set("university", universityId);
    if (mode === "reserve") params.set("mode", "reserve");
    router.push(`/hostels${params.size ? `?${params.toString()}` : ""}`);
  }

  return (
    <form onSubmit={submit} className="border border-line-strong bg-paper p-3 sm:p-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_auto] sm:items-end">
        <div>
          <label htmlFor="home-university" className="label">
            University
          </label>
          <select
            id="home-university"
            className={ui.input}
            value={universityId}
            onChange={(event) => setUniversityId(event.target.value)}
          >
            <option value="">All universities</option>
            {universities.map((university) => (
              <option key={university.id} value={university.id}>
                {university.name} — {university.city}
              </option>
            ))}
          </select>
        </div>
        <div>
          <span className="label">I want to</span>
          <div className="flex h-10 items-center border border-line-strong bg-surface p-0.5 text-sm">
            <button
              type="button"
              onClick={() => setMode("book")}
              aria-pressed={mode === "book"}
              className={`h-full flex-1 rounded-sm px-2 font-medium ${mode === "book" ? "bg-teal-700 text-white" : "text-ink-700"}`}
            >
              Book now
            </button>
            <button
              type="button"
              onClick={() => setMode("reserve")}
              aria-pressed={mode === "reserve"}
              className={`h-full flex-1 rounded-sm px-2 font-medium ${mode === "reserve" ? "bg-teal-700 text-white" : "text-ink-700"}`}
            >
              Reserve early
            </button>
          </div>
        </div>
        <button type="submit" className={`${ui.btn} w-full sm:w-auto`}>
          Search hostels
        </button>
      </div>
    </form>
  );
}
