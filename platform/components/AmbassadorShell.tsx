import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, pendingPasswordChangeUser } from "@/lib/auth";
import { getBrand } from "@/lib/settings";
import { Brand } from "./Brand";
import { LogoutButton } from "./LogoutButton";
import { DashboardNav } from "./DashboardNav";

const NAV = [
  { href: "/ambassador", label: "Overview" },
  { href: "/ambassador/referrals", label: "Referrals" },
  { href: "/ambassador/commissions", label: "Commissions" },
  { href: "/ambassador/toolkit", label: "Sharing toolkit" },
];

export async function AmbassadorShell({ children }: { children: React.ReactNode }) {
  const [user, pendingPasswordChange, brand] = await Promise.all([
    currentUser(),
    pendingPasswordChangeUser(),
    getBrand(),
  ]);
  if (pendingPasswordChange) redirect("/change-password");
  if (!user) redirect("/login?next=/ambassador");
  if (user.role !== "ambassador" && user.role !== "admin") redirect("/");

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Brand name={brand.name} short={brand.short} />
            <span className="rounded-sm border border-flame-600/30 bg-flame-50 px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-flame-800">
              Ambassador
            </span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-ink-500 sm:inline">{user.full_name}</span>
            <Link href="/" className="text-ink-600 hover:text-ink-950">Public site</Link>
            <LogoutButton />
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <DashboardNav items={NAV} />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
      <footer className="mx-auto max-w-6xl px-4 pb-10 text-xs text-ink-500 sm:px-6">
        Referral commissions are paid for completed bookings only, never for sign-ups. Ambassador accounts are
        created by invitation.
      </footer>
    </div>
  );
}
