"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Phase = "idle" | "rising" | "reveal" | "gone";

/**
 * The opening act.
 *
 * A student taps the phone; a building rises out of the screen, its windows
 * light up one by one, and the page underneath is revealed. It plays once per
 * browser, can be skipped at any moment, and never runs at all for a visitor
 * who asks for reduced motion — in that case it is not even rendered.
 *
 * Everything visual is CSS driven by one `data-phase` / `data-tapped` pair; this
 * component only owns the timing and the scroll lock.
 */
export function Overture() {
  const [enabled, setEnabled] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [tapped, setTapped] = useState(false);
  const timers = useRef<number[]>([]);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  // Decide once, on the client: play only for a first visit on a capable device.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let seen = "";
    try {
      seen = window.localStorage.getItem("hg-overture-seen") ?? "";
    } catch {
      return; // storage blocked: never risk replaying on every navigation
    }
    if (seen) return;
    setEnabled(true);
  }, []);

  // Hold the page still while the act plays.
  useEffect(() => {
    if (!enabled) return;
    document.documentElement.classList.add("overture-lock");
    return () => document.documentElement.classList.remove("overture-lock");
  }, [enabled]);

  const finish = useCallback(() => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    document.documentElement.classList.remove("overture-lock");
    try {
      window.localStorage.setItem("hg-overture-seen", String(Date.now()));
    } catch {
      /* ignore */
    }
    setPhase("reveal");
    window.setTimeout(() => setPhase("gone"), 720);
  }, []);

  const tap = useCallback(() => {
    if (tapped) return;
    setTapped(true);
    setPhase("rising");
    // Let the building finish rising and the windows finish arriving.
    later(finish, 3400);
  }, [tapped, later, finish]);

  // A visitor can always get out of the way.
  const skip = useCallback(() => finish(), [finish]);

  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter") skip();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      timers.current.forEach((id) => window.clearTimeout(id));
    };
  }, [enabled, skip]);

  if (!enabled) return null;

  return (
    <div
      className="overture"
      data-phase={phase}
      data-tapped={tapped}
      role="dialog"
      aria-modal="true"
      aria-label="Hostel Ghana — open the door to your room"
    >
      <div aria-hidden="true" className="overture-grid" />
      <div aria-hidden="true" className="overture-glow" />

      <button type="button" onClick={skip} className="overture-skip">
        Skip
      </button>

      <div className="relative flex flex-col items-center px-6">
        <div className="overture-stage">
          {/* The phone the student is holding. */}
          <div className="phone" aria-hidden="true">
            <div className="phone-screen">
              <span className="relative grid h-14 w-14 place-items-center">
                <span className="tap-ring" />
                <svg viewBox="0 0 24 24" className="h-6 w-6 text-flame-700" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" strokeLinejoin="round" />
                </svg>
              </span>
            </div>
          </div>

          {/* The building that grows out of it. */}
          <div className="building" aria-hidden="true">
            <div className="wall wall-back" />
            <div className="wall wall-side" />
            <div className="wall">
              <span className="windows">
                {Array.from({ length: 12 }).map((_, index) => {
                  const column = index % 4;
                  const row = Math.floor(index / 4);
                  return (
                    <span
                      key={index}
                      className={`win ${index % 5 === 3 ? "win-cool" : ""}`}
                      style={{
                        left: `${12 + column * 21}%`,
                        top: `${14 + row * 27}%`,
                        // Windows light in a wave from the bottom left.
                        "--win-delay": `${500 + index * 90}ms`,
                      } as React.CSSProperties}
                    />
                  );
                })}
              </span>
            </div>
            <div className="roof" />
          </div>

          {/* The hand, drawn rather than photographed. */}
          <div className="hand" aria-hidden="true">
            <span className="hand-shaft" />
            <span className="hand-crease" />
            <span className="hand-nail" />
          </div>
        </div>

        <div className="overture-copy" data-hidden={tapped}>
          <p className="display text-[1.6rem] text-paper sm:text-[2rem]">Someone is waiting for a room.</p>
          <button
            type="button"
            onClick={tap}
            className="mt-5 inline-flex h-11 items-center gap-2.5 border border-white/25 bg-white/[0.04] px-5 text-sm font-medium text-paper transition-colors hover:border-flame-700 hover:bg-flame-700/10"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-flame-700 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-flame-700" />
            </span>
            Tap the phone
          </button>
          <p className="overture-hint mt-3">One tap opens the door</p>
        </div>

        {tapped && (
          <p className="display mt-6 text-center text-[1.35rem] text-paper sm:text-[1.6rem]">
            Every room here is real, verified, and priced in cedis.
          </p>
        )}
      </div>
    </div>
  );
}
