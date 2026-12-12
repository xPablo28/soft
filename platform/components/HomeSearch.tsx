"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function HomeSearch({ universities }: { universities: { id: string; name: string; city: string }[] }) {
  const router = useRouter();
  const [universityId, setUniversityId] = useState("");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (universityId) params.set("university", universityId);
    router.push(`/hostels${params.size ? `?${params.toString()}` : ""}`);
  }

  return (
    <form
      onSubmit={submit}
      className="border border-white/15 bg-white/[0.04] p-3 backdrop-blur-sm sm:p-4"
    >
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div>
          <label
            htmlFor="home-university"
            className="mb-1.5 block text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-paper/45"
          >
            University
          </label>
          <select
            id="home-university"
            className="h-10 w-full rounded-none border border-white/20 bg-ink-900 px-3 text-sm text-paper [&>option]:bg-ink-900 focus:border-flame-700 focus:outline-none"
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
        <button
          type="submit"
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-none bg-flame-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-flame-800 sm:w-auto"
        >
          Search hostels
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </form>
  );
}
