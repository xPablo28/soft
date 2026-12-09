"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function DashboardNav({ items }: { items: { href: string; label: string }[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Dashboard" className="-mx-1 flex gap-1 overflow-x-auto border-b border-line pb-px">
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
            className={`whitespace-nowrap rounded-t-sm px-3 py-2 text-sm ${
              active
                ? "border-b-2 border-teal-700 font-semibold text-ink-950"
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
