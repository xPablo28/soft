import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, isStaff, pendingPasswordChangeUser } from "@/lib/auth";
import { getBrand } from "@/lib/settings";
import { Brand } from "./Brand";
import { LogoutButton } from "./LogoutButton";
import { DashboardNav } from "./DashboardNav";

const ADMIN_NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/students", label: "Students" },
  { href: "/admin/managers", label: "Managers" },
  { href: "/admin/hostels", label: "Hostels" },
  { href: "/admin/reservations", label: "Reservations" },
  { href: "/admin/bookings", label: "Bookings" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/finance", label: "Finance" },
  { href: "/admin/settlements", label: "Settlements" },
  { href: "/admin/ambassadors", label: "Ambassadors" },
  { href: "/admin/support", label: "Support" },
  { href: "/admin/chat", label: "Live chat" },
  { href: "/admin/audit", label: "Audit log" },
  { href: "/admin/maintenance", label: "Maintenance" },
  { href: "/admin/settings", label: "Settings" },
];

/** Support agents get the operational screens only: no finance, settlements or settings. */
const SUPPORT_NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/students", label: "Students" },
  { href: "/admin/hostels", label: "Hostels" },
  { href: "/admin/reservations", label: "Reservations" },
  { href: "/admin/bookings", label: "Bookings" },
  { href: "/admin/support", label: "Support" },
  { href: "/admin/chat", label: "Live chat" },
];

export async function AdminShell({ children }: { children: React.ReactNode }) {
  const [user, pendingPasswordChange, brand] = await Promise.all([
    currentUser(),
    pendingPasswordChangeUser(),
    getBrand(),
  ]);
  if (pendingPasswordChange) redirect("/change-password");
  if (!user) redirect("/admin/login?next=/admin");
  if (!isStaff(user)) redirect("/");

  return (
    <div className="min-h-screen">
      <header className="border-b border-white/10 bg-ink-950 text-paper">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Brand name={brand.name} short={brand.short} tone="light" />
            <span className={`rounded-none px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
              user.role === "admin" ? "bg-flame-700 text-white" : "border border-white/25 text-paper/80"
            }`}>
              {user.role === "admin" ? "Admin console" : "Support"}
            </span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-paper/45 sm:inline">{user.full_name}</span>
            <Link href="/" className="text-paper/70 hover:text-paper">Public site</Link>
            <LogoutButton />
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <DashboardNav items={user.role === "admin" ? ADMIN_NAV : SUPPORT_NAV} />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
      <footer className="mx-auto max-w-7xl px-4 pb-10 text-xs text-ink-400 sm:px-6">
        {user.role === "support"
          ? "Support accounts can act on tickets, listings and reservations. Financial records are restricted to administrators."
          : "Every administrative action is written to the audit log. Financial figures come from the ledger; nothing is estimated."}
      </footer>
    </div>
  );
}
