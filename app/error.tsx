"use client";

import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const misconfigured = error.message.includes("DATABASE_URL");

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-5 py-16">
      <div className="w-full max-w-md border border-line bg-surface p-6">
        <h1 className="text-lg font-semibold text-ink-950">
          {misconfigured ? "The research database is not connected" : "Something went wrong"}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">
          {misconfigured
            ? "This deployment is missing its DATABASE_URL setting, so survey responses cannot be saved yet. A researcher needs to finish the setup described in the README."
            : "The page could not be loaded. If you were submitting a response, check that nothing is missing and try again. Nothing is saved until the confirmation page appears."}
        </p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-10 items-center rounded-sm bg-forest-700 px-4 text-sm font-semibold text-white hover:bg-forest-800"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex h-10 items-center rounded-sm border border-line-strong px-4 text-sm font-medium text-ink-700"
          >
            Back to start
          </a>
        </div>
      </div>
    </div>
  );
}
