"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Step = {
  eyebrow: string;
  title: string;
  body: string;
  /** A short list of what the step covers, shown beside the text on wide screens. */
  points: string[];
  href: string;
  action: string;
};

const STEPS: Step[] = [
  {
    eyebrow: "Step 1 of 3",
    title: "Find a hostel near your campus",
    body: "Start from your university and see every verified hostel within walking or short transport distance, with the real price of the cheapest room.",
    points: [
      "Filter by university, price, room type or facility",
      "Every listing is checked by our team before it appears",
      "Photos, house rules and security details on each page",
    ],
    href: "/hostels",
    action: "Browse the directory",
  },
  {
    eyebrow: "Step 2 of 3",
    title: "Choose a room and your dates",
    body: "Each hostel publishes its room categories with the price, how many people a room takes, and how many rooms are free right now — so you know what you are getting before you pay.",
    points: [
      "Rooms priced per year, in cedis",
      "Live availability, not a guess",
      "One clear booking panel on every hostel page",
    ],
    href: "/universities",
    action: "Start from a university",
  },
  {
    eyebrow: "Step 3 of 3",
    title: "Pay, and get the room confirmed",
    body: "The room is held for 20 minutes while your payment is verified by Paystack on our server. You get a booking reference and a receipt, and the manager is told the moment it clears.",
    points: [
      "Card or mobile money through Paystack",
      "The room is released automatically if payment fails",
      "Track the booking and message the manager in your dashboard",
    ],
    href: "/register?role=student",
    action: "Create an account",
  },
];

/**
 * "How booking works", as a walkthrough rather than a wall of text.
 *
 * It opens from the hero on a first visit, can be dismissed for good, and is
 * always reachable again from the page. Built on <dialog> so focus trapping,
 * Escape and the backdrop come from the browser instead of hand-written code.
 */
export function SiteTour({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const current = STEPS[step];

  // Open once per browser, a beat after the page settles so it does not fight
  // the hero animation.
  useEffect(() => {
    if (!defaultOpen) return;
    let seen = "1";
    try {
      seen = window.localStorage.getItem("hg-tour-seen") ?? "";
    } catch {
      return; // storage blocked: do not nag on every visit
    }
    if (seen) return;
    // The opening act owns a first visit. Wait for a later one so the two
    // never stack on the same screen.
    let overtureSeen = "1";
    try {
      overtureSeen = window.localStorage.getItem("hg-overture-seen") ?? "";
    } catch {
      /* ignore */
    }
    if (!overtureSeen) return;
    const timer = setTimeout(() => {
      setOpen(true);
      try {
        window.localStorage.setItem("hg-tour-seen", String(Date.now()));
      } catch {
        /* ignore */
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [defaultOpen]);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open]);

  const close = useCallback(() => setOpen(false), []);

  function advance() {
    if (step < STEPS.length - 1) setStep(step + 1);
    else close();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setStep(0);
          setOpen(true);
        }}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-flame-800 underline underline-offset-2 hover:text-flame-700"
      >
        <TourIcon />
        How booking works
      </button>

      <dialog
        ref={dialog}
        onClose={close}
        onClick={(event) => {
          // Clicking the backdrop (outside the panel) dismisses the tour.
          if (event.target === dialog.current) close();
        }}
        aria-labelledby="tour-title"
        className="tour-dialog m-auto max-h-[calc(100dvh-1.5rem)] w-[min(46rem,calc(100vw-1.5rem))] overflow-y-auto border border-line bg-surface p-0 text-ink-900 shadow-[0_40px_120px_-45px_rgb(10_10_11/0.8)] backdrop:bg-ink-950/60"
      >
        <div className="relative">
          {/* Progress rail */}
          <div className="flex items-center gap-1.5 border-b border-line py-3 pl-5 pr-14" aria-hidden="true">
            {STEPS.map((item, index) => (
              <span
                key={item.eyebrow}
                className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                  index <= step ? "bg-flame-600" : "bg-line"
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={close}
            aria-label="Close the tour"
            className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-sm text-ink-500 transition hover:bg-paper hover:text-ink-900"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>

          <div className="px-5 pb-5 pt-4 sm:px-7 sm:pb-6">
            <p className="eyebrow">{current.eyebrow}</p>
            <h2 id="tour-title" className="display mt-2 text-[1.7rem] text-ink-950 sm:text-[2rem]">
              {current.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">{current.body}</p>

            <ul key={step} className="tour-points mt-4 space-y-2">
              {current.points.map((point) => (
                <li key={point} className="flex items-start gap-2 text-sm text-ink-800">
                  <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-flame-600" />
                  {point}
                </li>
              ))}
            </ul>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <div className="flex items-center gap-1.5">
                {STEPS.map((item, index) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => setStep(index)}
                    aria-label={`Go to ${item.eyebrow}`}
                    aria-current={index === step}
                    className={`h-2 w-2 rounded-full transition ${index === step ? "bg-flame-700" : "bg-line-strong hover:bg-ink-400"}`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={close} className="px-2 text-xs font-medium text-ink-500 hover:text-ink-800">
                  Skip
                </button>
                {step > 0 && (
                  <button type="button" onClick={() => setStep(step - 1)} className="inline-flex h-9 items-center rounded-none border border-line-strong px-3 text-xs font-medium text-ink-800 hover:border-ink-950">
                    Back
                  </button>
                )}
                <a href={current.href} className="inline-flex h-9 items-center rounded-none border border-ink-950/25 px-3 text-xs font-medium text-ink-900 hover:border-ink-950">
                  {current.action}
                </a>
                <button type="button" onClick={advance} className="inline-flex h-9 items-center rounded-none bg-ink-950 px-4 text-xs font-semibold text-paper hover:bg-ink-800">
                  {step === STEPS.length - 1 ? "Got it" : "Next"}
                </button>
              </div>
            </div>
          </div>
        </div>

        <style>{`
          .tour-dialog[open] { animation: tour-in 260ms cubic-bezier(0.22, 1, 0.36, 1); }
          .tour-dialog::backdrop { animation: tour-fade 220ms ease; }
          .tour-points > li { animation: rise 380ms cubic-bezier(0.22, 1, 0.36, 1) both; }
          .tour-points > li:nth-child(2) { animation-delay: 60ms; }
          .tour-points > li:nth-child(3) { animation-delay: 120ms; }
          @keyframes tour-in {
            from { opacity: 0; transform: translate3d(0, 14px, 0) scale(0.985); }
            to { opacity: 1; transform: none; }
          }
          @keyframes tour-fade { from { opacity: 0; } to { opacity: 1; } }
          @media (prefers-reduced-motion: reduce) {
            .tour-dialog[open], .tour-dialog::backdrop, .tour-points > li { animation: none; }
          }
        `}</style>
      </dialog>
    </>
  );
}

function TourIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8h.01M11 12h1v4h1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
