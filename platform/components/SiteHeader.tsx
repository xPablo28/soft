import Link from "next/link";
import { Brand } from "./Brand";
import { MobileSiteMenu } from "./MobileSiteMenu";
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
    <header className="site-header">
      <div className="site-header-inner">
        <Brand name={brand.name} short={brand.short} tone="dark" />

        <nav aria-label="Main navigation" className="site-nav">
          <Link href="/hostels" className="site-nav-link">Find a hostel</Link>
          <Link href="/universities" className="site-nav-link">Universities</Link>
          <Link href="/reserve" className="site-nav-link">Reserve early</Link>
          <Link href="/support" className="site-nav-link">Help &amp; support</Link>
        </nav>

        <div className="site-header-actions">
          {user ? (
            <>
              <Link
                href="/notifications"
                className="site-notifications"
                aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
              >
                <BellIcon />
                {unreadCount > 0 && <span>{unreadCount}</span>}
              </Link>
              <Link href={dashboardPath(user.role)} className="site-dashboard-link">Dashboard</Link>
              {user.role === "manager" && (
                <Link href="/hostels/new" className="site-header-cta">List a hostel</Link>
              )}
            </>
          ) : (
            <>
              <Link href="/login" className="site-signin">Sign in</Link>
              <Link href="/register" className="site-header-cta">Create account</Link>
            </>
          )}
        </div>

        <MobileSiteMenu dashboardHref={user ? dashboardPath(user.role) : undefined} />
      </div>
    </header>
  );
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 20a2 2 0 0 0 4 0" strokeLinecap="round" />
    </svg>
  );
}
