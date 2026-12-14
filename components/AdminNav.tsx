"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const links = [
  { href: "/admin", label: "Overview", exact: true },
  { href: "/admin/responses/student", label: "Student responses" },
  { href: "/admin/responses/manager", label: "Manager responses" },
  { href: "/admin/reports", label: "Charts & report" },
  { href: "/admin/data", label: "Exports" },
];

export function AdminNav({ email, role }: { email: string; role: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [open, setOpen] = useState(false);

  async function signOut() {
    setPending(true);
    try {
      await fetch("/api/admin/logout", { method: "POST" });
      router.replace("/admin/login");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex h-14 items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-sm bg-ink-950 text-[11px] font-semibold text-white">
                HR
              </span>
              <span className="text-sm font-semibold text-ink-950">Research dashboard</span>
            </Link>
          </div>
          <div className="hidden items-center gap-3 sm:flex">
            <span className="text-xs text-ink-500">
              {email} <span className="text-ink-400">·</span> {role}
            </span>
            <button
              type="button"
              onClick={signOut}
              disabled={pending}
              className="rounded-sm border border-line-strong px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:border-ink-400 disabled:opacity-50"
            >
              {pending ? "Signing out…" : "Sign out"}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="rounded-sm border border-line-strong px-2.5 py-1.5 text-xs font-medium text-ink-700 sm:hidden"
            aria-expanded={open}
          >
            Menu
          </button>
        </div>
        <nav aria-label="Dashboard" className="hidden gap-1 pb-2 sm:flex">
          {links.map((link) => {
            const active = link.exact ? pathname === link.href : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-sm px-2.5 py-1.5 text-[13px] font-medium ${
                  active ? "bg-paper text-ink-950" : "text-ink-600 hover:bg-paper hover:text-ink-900"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
        {open && (
          <div className="border-t border-line py-2 sm:hidden">
            <nav aria-label="Dashboard" className="grid gap-1">
              {links.map((link) => {
                const active = link.exact ? pathname === link.href : pathname.startsWith(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-sm px-2 py-2 text-sm ${active ? "bg-paper font-medium text-ink-950" : "text-ink-600"}`}
                  >
                    {link.label}
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={signOut}
                className="px-2 py-2 text-left text-sm text-red-ink"
                disabled={pending}
              >
                {pending ? "Signing out…" : "Sign out"}
              </button>
            </nav>
          </div>
        )}
      </div>
    </header>
  );
}
