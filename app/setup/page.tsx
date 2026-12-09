import { ResearchFooter, ResearchHeader } from "@/components/ResearchHeader";

export const metadata = { title: "Setup required" };
export const dynamic = "force-dynamic";

/**
 * Shown when the application is running without a database connection. It
 * contains no survey content, so respondents never see a broken form.
 */
export default function SetupPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <ResearchHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-12">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-ink">Setup required</p>
        <h1 className="mt-2 text-2xl font-semibold text-ink-950">The research database is not connected</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-700">
          This deployment has no <code className="rounded-sm bg-paper px-1 py-0.5 text-sm">DATABASE_URL</code>{" "}
          environment variable, so no survey responses can be saved. Surveys are disabled until the database is
          configured; no data has been lost.
        </p>
        <section className="mt-6 border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold text-ink-950">Administrator checklist</h2>
          <ol className="mt-3 space-y-2.5 text-sm leading-relaxed text-ink-600">
            <li>
              <span className="font-medium text-ink-900">1.</span> Create a PostgreSQL database (for example a
              Supabase project) and run{" "}
              <code className="rounded-sm bg-paper px-1 py-0.5 text-xs">supabase/migrations/0001_init.sql</code> in
              its SQL editor.
            </li>
            <li>
              <span className="font-medium text-ink-900">2.</span> Add{" "}
              <code className="rounded-sm bg-paper px-1 py-0.5 text-xs">DATABASE_URL</code> to the Vercel project
              environment variables with the connection string.
            </li>
            <li>
              <span className="font-medium text-ink-900">3.</span> Create the first administrator account with{" "}
              <code className="rounded-sm bg-paper px-1 py-0.5 text-xs">npm run admin:create</code>.
            </li>
            <li>
              <span className="font-medium text-ink-900">4.</span> Redeploy, then share the survey links shown on the
              home page.
            </li>
          </ol>
        </section>
        <p className="mt-4 text-xs leading-relaxed text-ink-500">
          Full instructions are in the repository README under &ldquo;Production deployment&rdquo;.
        </p>
      </main>
      <ResearchFooter />
    </div>
  );
}
