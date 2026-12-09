import type { Metadata } from "next";
import Link from "next/link";
import { ResearchFooter, ResearchHeader } from "@/components/ResearchHeader";

export const metadata: Metadata = { title: "Response recorded" };

type SearchParams = Promise<{ ref?: string; type?: string }>;

export default async function SubmittedPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const reference = typeof params.ref === "string" ? params.ref.replace(/[^A-Za-z0-9-]/g, "").slice(0, 32) : "";
  const type = params.type === "manager" ? "manager" : params.type === "student" ? "student" : "";

  return (
    <div className="flex min-h-dvh flex-col">
      <ResearchHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-12">
        <div className="border border-line bg-surface p-6 sm:p-8">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-forest-50 text-forest-700">
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-5 w-5">
              <path d="M4 10.5l4 4 8-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <h1 className="mt-4 text-xl font-semibold text-ink-950">Response recorded</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-700">
            Thank you for participating in our research. Your response has been recorded successfully.
          </p>
          {reference && (
            <dl className="mt-4 border-y border-line py-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-500">Response reference</dt>
                <dd className="tabular font-semibold text-ink-950">{reference}</dd>
              </div>
              {type && (
                <div className="mt-1.5 flex justify-between gap-3">
                  <dt className="text-ink-500">Survey</dt>
                  <dd className="text-ink-800">{type === "student" ? "Student survey" : "Hostel manager survey"}</dd>
                </div>
              )}
            </dl>
          )}
          <p className="mt-4 text-sm leading-relaxed text-ink-600">
            Keep the reference above if you need to refer to this response. It does not identify you personally. No
            payment was requested and none is required.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Link
              href="/"
              className="inline-flex h-11 items-center justify-center rounded-sm bg-forest-700 px-5 text-sm font-semibold text-white hover:bg-forest-800"
            >
              Finish
            </Link>
          </div>
        </div>
        <p className="mt-4 text-sm text-ink-500">
          The next respondent can open this page again by scanning the survey link. Each device can submit one student
          and one hostel manager response.
        </p>
      </main>
      <ResearchFooter />
    </div>
  );
}
