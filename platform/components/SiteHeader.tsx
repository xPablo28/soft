import Link from "next/link";
import { SUPPORT_LINE } from "@/lib/support-line";
import { Brand } from "./Brand";
import { getBrand } from "@/lib/settings";
import { currentUser, dashboardPath } from "@/lib/auth";
import { queryOne } from "@/lib/db";

export async function SiteHeader() {
  const [brand, user] = await Promise.all([getBrand(), currentUser()]);
  const unread = user
    ? await queryOne<{ count: string }>(
        "select count(*)::text as count from notifications where user_id = $1 and read_at is null",
        [user.id],
      )
    : null;
  const unreadCount = Number(unread?.count ?? 0);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-3 px-4 sm:gap-4 sm:px-6">
        <Brand name={brand.name} short={brand.short} />
        <nav
          aria-label="Main"
          className="mr-auto hidden min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap text-sm [&>a]:shrink-0 md:flex"
        >
          <Link href="/hostels" className="rounded-sm px-3 py-2 text-ink-700 hover:bg-paper hover:text-ink-950">
            Find a hostel
          </Link>
          <Link href="/universities" className="rounded-sm px-3 py-2 text-ink-700 hover:bg-paper hover:text-ink-950">
            Universities
          </Link>
          <Link href="/reserve" className="rounded-sm px-3 py-2 text-ink-700 hover:bg-paper hover:text-ink-950">
            Reserving early
          </Link>
          <Link href="/support" className="rounded-sm px-3 py-2 text-ink-700 hover:bg-paper hover:text-ink-950">
            Support
          </Link>
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {user ? (
            <>
              <Link href="/notifications" className="relative rounded-sm px-2.5 py-2 text-sm text-ink-700 hover:bg-paper" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}>
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M10 20a2 2 0 0 0 4 0" strokeLinecap="round" />
                </svg>
                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-teal-700 px-1 text-[10px] font-semibold text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
              <Link href={dashboardPath(user.role)} className="hidden text-sm font-medium text-ink-800 hover:text-teal-700 sm:block">
                Dashboard
              </Link>
              {user.role === "manager" && (
                <Link href="/hostels/new" className={linkButton}>
                  List a hostel
                </Link>
              )}
            </>
          ) : (
            <>
              <a
                href={SUPPORT_LINE.tel}
                className="hidden items-center gap-1.5 whitespace-nowrap rounded-sm border-l border-line px-2.5 py-2 text-sm font-medium text-teal-800 hover:bg-paper xl:inline-flex"
                title={`Call the support line — ${SUPPORT_LINE.hours}`}
                aria-label={`Call the support line on ${SUPPORT_LINE.display}`}
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                  <path d="M4 5c0-.6.4-1 1-1h3l1.5 4-2 1.5a12 12 0 005 5L14 12.5 18 14v3a1 1 0 01-1 1A14 14 0 014 5z" strokeLinejoin="round" />
                </svg>
                Support {SUPPORT_LINE.display}
              </a>
              <Link href="/login" className="whitespace-nowrap rounded-sm px-2 py-2 text-sm font-medium text-ink-800 hover:bg-paper sm:px-3">
                Sign in
              </Link>
              <Link href="/register" className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-sm bg-teal-700 px-3 text-sm font-semibold text-white hover:bg-teal-800 sm:px-3.5">
                Create account
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

const linkButton = "hidden h-9 items-center rounded-sm border border-line-strong px-3 text-sm font-medium text-ink-800 hover:border-ink-400 sm:inline-flex";
