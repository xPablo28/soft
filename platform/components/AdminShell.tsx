import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, isStaff } from "@/lib/auth";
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
  const [user, brand] = await Promise.all([currentUser(), getBrand()]);
  if (!user) redirect("/admin/login?next=/admin");
  if (!isStaff(user)) redirect("/");

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Brand name={brand.name} short={brand.short} />
            <span className={`rounded-sm px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide ${
              user.role === "admin" ? "border border-ink-950/20 bg-ink-950 text-white" : "border border-amber-ink/30 bg-amber-bg text-amber-ink"
            }`}>
              {user.role === "admin" ? "Admin console" : "Support"}
            </span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-ink-500 sm:inline">{user.full_name}</span>
            <Link href="/" className="text-ink-600 hover:text-ink-950">Public site</Link>
            <LogoutButton />
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <DashboardNav items={user.role === "admin" ? ADMIN_NAV : SUPPORT_NAV} />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
      <footer className="mx-auto max-w-7xl px-4 pb-10 text-xs text-ink-500 sm:px-6">
        {user.role === "support"
          ? "Support accounts can act on tickets, listings and reservations. Financial records are restricted to administrators."
          : "Every administrative action is written to the audit log. Financial figures come from the ledger; nothing is estimated."}
      </footer>
    </div>
  );
}
