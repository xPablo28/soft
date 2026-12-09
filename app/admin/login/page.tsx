import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";
import { isMisconfigured } from "@/lib/db";

export const metadata: Metadata = { title: "Administrator sign-in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  if (isMisconfigured()) redirect("/setup");
  const session = await getSession();
  if (session) redirect("/admin");
  const params = await searchParams;
  const next = typeof params.next === "string" && params.next.startsWith("/admin") ? params.next : "/admin";

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-sm bg-ink-950 text-xs font-semibold text-white">
            HR
          </span>
          <span className="text-sm font-semibold text-ink-950">Hostel Reservation Study</span>
        </div>
        <div className="mt-5 border border-line bg-surface p-6">
          <h1 className="text-lg font-semibold text-ink-950">Administrator sign-in</h1>
          <p className="mt-1 text-sm text-ink-600">
            Access is restricted to the research team. Survey responses are never public.
          </p>
          <LoginForm next={next} />
        </div>
        <p className="mt-4 text-xs leading-relaxed text-ink-500">
          Accounts are created by the research lead on the server. Failed attempts are rate limited.
        </p>
      </div>
    </div>
  );
}
