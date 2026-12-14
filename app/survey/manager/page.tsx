import type { Metadata } from "next";
import Link from "next/link";
import { ResearchFooter, ResearchHeader } from "@/components/ResearchHeader";
import { SurveyForm } from "@/components/SurveyForm";
import { SURVEY_META } from "@/lib/study";
import { isMisconfigured } from "@/lib/db";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: SURVEY_META.manager.title,
  description: SURVEY_META.manager.description,
};

export const dynamic = "force-dynamic";

export default function ManagerSurveyPage() {
  if (isMisconfigured()) redirect("/setup");
  return (
    <div className="flex min-h-dvh flex-col">
      <ResearchHeader current="manager" />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-6 sm:py-10">
        <div className="mb-4">
          <Link href="/" className="text-xs font-medium text-ink-500 hover:text-ink-900">
            ← Research information
          </Link>
          <h1 className="mt-2 text-xl font-semibold text-ink-950 sm:text-2xl">Hostel manager survey</h1>
          <p className="mt-1 text-sm text-ink-600">
            {SURVEY_META.manager.description} {SURVEY_META.manager.minutes}.
          </p>
        </div>
        <SurveyForm type="manager" />
      </main>
      <ResearchFooter />
    </div>
  );
}
