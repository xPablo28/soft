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
    <header className="sticky top-0 z-30 border-b border-white/10 bg-ink-950/95 text-paper backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-3 px-4 sm:gap-4 sm:px-6">
        <Brand name={brand.name} short={brand.short} tone="light" />
        <nav
          aria-label="Main"
          className="mr-auto hidden min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap text-sm [&>a]:shrink-0 md:flex"
        >
          <Link href="/hostels" className={navLink}>
            Find a hostel
          </Link>
          <Link href="/universities" className={navLink}>
            Universities
          </Link>
          <Link href="/reserve" className={navLink}>
            Reserving early
          </Link>
          <Link href="/support" className={navLink}>
            Support
          </Link>
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {user ? (
            <>
              <Link href="/notifications" className="relative rounded-none px-2.5 py-2 text-sm text-paper/75 hover:text-paper" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}>
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M10 20a2 2 0 0 0 4 0" strokeLinecap="round" />
                </svg>
                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-flame-700 px-1 text-[10px] font-semibold text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
              <Link href={dashboardPath(user.role)} className="hidden text-sm font-medium text-paper/85 hover:text-paper sm:block">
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
                className="hidden items-center gap-1.5 whitespace-nowrap border-l border-white/15 px-3 py-2 text-sm font-medium text-flame-100 hover:text-flame-600 xl:inline-flex"
                title={`Call the support line — ${SUPPORT_LINE.hours}`}
                aria-label={`Call the support line on ${SUPPORT_LINE.display}`}
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                  <path d="M4 5c0-.6.4-1 1-1h3l1.5 4-2 1.5a12 12 0 005 5L14 12.5 18 14v3a1 1 0 01-1 1A14 14 0 014 5z" strokeLinejoin="round" />
                </svg>
                Support {SUPPORT_LINE.display}
              </a>
              <Link href="/login" className="whitespace-nowrap px-2 py-2 text-sm font-medium text-paper/85 hover:text-paper sm:px-3">
                Sign in
              </Link>
              <Link href="/register" className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-none bg-flame-700 px-3 text-sm font-semibold text-white hover:bg-flame-800 sm:px-3.5">
                Create account
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

const navLink =
  "relative px-3 py-2 text-ink-400 hover:text-paper after:absolute after:inset-x-3 after:-bottom-px after:h-px after:origin-left after:scale-x-0 after:bg-flame-700 after:transition-transform after:duration-200 hover:after:scale-x-100";

const linkButton =
  "hidden h-9 items-center rounded-none border border-white/25 px-3 text-sm font-medium text-paper hover:border-paper sm:inline-flex";
