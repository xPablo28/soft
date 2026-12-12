"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function DashboardNav({
  items,
  tone = "light",
}: {
  items: { href: string; label: string }[];
  /** "light" sits on the dark console bar; "dark" on a warm-white header. */
  tone?: "light" | "dark";
}) {
  const pathname = usePathname();
  const onDark = tone === "light";
  return (
    <nav
      aria-label="Dashboard"
      className={`-mx-1 flex gap-1 overflow-x-auto pb-px ${onDark ? "border-b border-white/10" : "border-b border-line"}`}
    >
      {items.map((item) => {
        const active =
          item.href.split("/").length <= 2
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap px-3 py-2 text-sm transition-colors ${
              active
                ? `border-b-2 border-flame-700 font-semibold ${onDark ? "text-paper" : "text-ink-950"}`
                : onDark
                  ? "text-paper/55 hover:text-paper"
                  : "text-ink-600 hover:text-ink-950"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
