import { getSession } from "@/lib/auth";
import { isMisconfigured } from "@/lib/db";
import { redirect } from "next/navigation";
import { AdminNav } from "@/components/AdminNav";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (isMisconfigured()) redirect("/setup");
  const session = await getSession();
  if (!session) redirect("/admin/login");
  return (
    <div className="flex min-h-dvh flex-col">
      <AdminNav email={session.user.email} role={session.user.role} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-4 text-xs text-ink-500 sm:px-6">
          Research data is confidential. Access and exports are logged. Ghana Data Protection Act, 2012 (Act 843).
        </div>
      </footer>
    </div>
  );
}
