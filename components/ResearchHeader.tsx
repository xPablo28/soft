import Link from "next/link";

/**
 * Respondent-facing header. No administrator links are exposed here: the
 * dashboard is reached by direct URL only.
 */
export function ResearchHeader({ current }: { current?: "home" | "student" | "manager" }) {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-4">
        <Link href="/" className="group flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-sm bg-forest-700 text-sm font-semibold text-white">
            HR
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-semibold text-ink-950">Hostel Reservation Study</span>
            <span className="block text-xs text-ink-500">Accra, Ghana</span>
          </span>
        </Link>
        <nav aria-label="Survey navigation" className="hidden gap-1 text-sm sm:flex">
          <NavLink href="/survey/student" active={current === "student"}>
            Student survey
          </NavLink>
          <NavLink href="/survey/manager" active={current === "manager"}>
            Hostel manager survey
          </NavLink>
        </nav>
      </div>
    </header>
  );
}

function NavLink({ href, active, children }: { href: string; active?: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={
        active
          ? "rounded-sm bg-forest-50 px-3 py-1.5 font-medium text-forest-800"
          : "rounded-sm px-3 py-1.5 text-ink-600 hover:bg-paper hover:text-ink-900"
      }
    >
      {children}
    </Link>
  );
}

export function ResearchFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto max-w-3xl px-5 py-5 text-xs leading-relaxed text-ink-500">
        <p>
          Market research study on student accommodation and advance hostel reservations in Accra. Participation is
          voluntary and anonymous. Data is handled in line with the Ghana Data Protection Act, 2012 (Act 843).
        </p>
        <p className="mt-2">No payment is collected through this research application.</p>
      </div>
    </footer>
  );
}
