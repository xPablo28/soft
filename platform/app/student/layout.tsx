import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Brand } from "@/components/Brand";
import { getBrand } from "@/lib/settings";
import { DashboardNav } from "@/components/DashboardNav";
import { LogoutButton } from "@/components/LogoutButton";
import { Badge } from "@/components/ui";
import { ADMISSION_STATUS_LABELS } from "@/lib/ui";
import { getStudentProfile } from "@/lib/student";

export const dynamic = "force-dynamic";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [brand, profile] = await Promise.all([getBrand(), getStudentProfile(user.id)]);

  const items = [
    { href: "/student", label: "Overview" },
    { href: "/student/reservations", label: "My reservations" },
    { href: "/student/bookings", label: "My bookings" },
    { href: "/student/transactions", label: "Transactions" },
    { href: "/student/profile", label: "Academic profile" },
    { href: "/student/support", label: "Support cases" },
  ];

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface">

        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Brand name={brand.name} short={brand.short} />
            <div className="hidden items-center gap-2 text-xs text-ink-500 lg:flex">
              <span className="h-4 w-px bg-line" />
              Student dashboard
            </div>
          </div>
          <div className="flex items-center gap-4">
            {profile && (
              <span className="hidden items-center gap-2 text-xs text-ink-600 sm:flex">
                <span className="font-mono text-ink-700">{profile.student_ref ?? ""}</span>
              </span>
            )}
            <Badge
              status={profile?.admission_status === "admission_accepted" ? "confirmed" : "pending"}
              label={ADMISSION_STATUS_LABELS[profile?.admission_status ?? "planning_to_apply"]}
            />
            <LogoutButton />
          </div>
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <DashboardNav items={items} tone="dark" />
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}
