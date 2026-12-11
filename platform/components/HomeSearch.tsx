"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ui } from "@/lib/ui";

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
    <form onSubmit={submit} className="border border-line-strong bg-paper p-3 sm:p-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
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
        <button type="submit" className={`${ui.btn} w-full sm:w-auto`}>
          Search hostels
        </button>
      </div>
    </form>
  );
}
