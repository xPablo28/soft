import { requireUser } from "@/lib/auth";
import { Brand } from "@/components/Brand";
import { getBrand } from "@/lib/settings";
import { DashboardNav } from "@/components/DashboardNav";
import { LogoutButton } from "@/components/LogoutButton";

export async function ManagerShell({ children }: { children: React.ReactNode }) {
  const user = await requireUser(["manager"]);
  const brand = await getBrand();
  const items = [
    { href: "/manager", label: "Overview" },
    { href: "/manager/hostels", label: "Hostels" },
    { href: "/manager/reservations", label: "Reservations" },
    { href: "/manager/bookings", label: "Bookings" },
    { href: "/manager/compensation", label: "Compensation" },
    { href: "/manager/settlements", label: "Settlements" },
  ];
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Brand name={brand.name} short={brand.short} />
            <span className="hidden border-l border-line pl-6 text-xs text-ink-500 lg:block">Hostel manager dashboard</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden text-xs text-ink-600 sm:block">{user.manager_ref ?? user.full_name}</span>
            <LogoutButton />
          </div>
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <DashboardNav items={items} />
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}
