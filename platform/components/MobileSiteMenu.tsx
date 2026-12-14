"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export function MobileSiteMenu({ dashboardHref }: { dashboardHref?: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);

  const close = () => setOpen(false);

  return (
    <div className="site-mobile-menu">
      <button
        type="button"
        className="site-mobile-trigger"
        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={open}
        aria-controls="mobile-site-navigation"
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <CloseIcon /> : <MenuIcon />}
      </button>
      {open && (
        <nav id="mobile-site-navigation" aria-label="Mobile navigation" className="site-mobile-panel">
          <Link href="/hostels" onClick={close}>Find a hostel <ArrowIcon /></Link>
          <Link href="/universities" onClick={close}>Universities <ArrowIcon /></Link>
          <Link href="/reserve" onClick={close}>Reserve early <ArrowIcon /></Link>
          <Link href="/support" onClick={close}>Help &amp; support <ArrowIcon /></Link>
          {dashboardHref && <Link href={dashboardHref} onClick={close}>Your dashboard <ArrowIcon /></Link>}
        </nav>
      )}
    </div>
  );
}

function MenuIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M4 10h12m-5-5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
