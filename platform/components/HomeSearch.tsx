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
    <form onSubmit={submit} className="home-search">
      <label htmlFor="home-university" className="home-search-label">Find by university</label>
      <div className="home-search-row">
        <div className="home-search-select-wrap">
          <svg viewBox="0 0 20 20" className="home-search-pin" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M16 8.4c0 4.3-6 9-6 9s-6-4.7-6-9a6 6 0 1 1 12 0Z" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="10" cy="8" r="2" />
          </svg>
          <select
            id="home-university"
            className="home-search-select"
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
          <svg viewBox="0 0 20 20" className="home-search-chevron" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="m5 7.5 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <button type="submit" className="home-button home-button-teal">
          Find a hostel
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M4.5 12h15m-6-6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </form>
  );
}
