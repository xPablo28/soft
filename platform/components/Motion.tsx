"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * One controller for every animation on the site.
 *
 * It does three things and nothing else:
 *   - marks the document `js-reveal`, which is what makes `.reveal` start hidden
 *     (without JavaScript the class never appears and every section is visible);
 *   - reveals `[data-reveal]` elements as they enter the viewport;
 *   - turns `[data-tilt]` elements towards the pointer.
 *
 * Listening is delegated from the document, so it also covers markup that the
 * App Router streams in after a navigation. A single rAF loop writes the
 * transforms, and the whole thing stays idle on touch screens and for visitors
 * who ask for reduced motion.
 */
export function Motion() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    if (reduced.matches) return;

    root.classList.add("js-reveal");

    // ---- Reveal on scroll ---------------------------------------------------
    const reveal = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.shown = "true";
          reveal.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );

    const watch = () => {
      for (const element of document.querySelectorAll<HTMLElement>("[data-reveal]:not([data-shown])")) {
        reveal.observe(element);
      }
    };
    watch();

    // ---- Pointer tilt -------------------------------------------------------
    let frame = 0;
    let current: HTMLElement | null = null;
    let pointerX = 0;
    let pointerY = 0;

    const paint = () => {
      frame = 0;
      if (!current) return;
      const rect = current.getBoundingClientRect();
      const ratioX = (pointerX - rect.left) / rect.width - 0.5;
      const ratioY = (pointerY - rect.top) / rect.height - 0.5;
      const max = Number(current.dataset.tiltStrength ?? 7);
      // Rotating away from the pointer on Y and towards it on X reads as a
      // surface leaning back, which is the effect people expect from a card.
      current.style.setProperty("--tilt-y", `${(ratioX * max).toFixed(2)}deg`);
      current.style.setProperty("--tilt-x", `${(-ratioY * max).toFixed(2)}deg`);
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!finePointer.matches) return;
      const target = (event.target as Element | null)?.closest?.<HTMLElement>("[data-tilt]") ?? null;
      if (target !== current) {
        if (current) {
          current.dataset.tilting = "false";
          current.style.removeProperty("--tilt-x");
          current.style.removeProperty("--tilt-y");
          current.style.removeProperty("--lift");
        }
        current = target;
        if (current) {
          current.dataset.tilting = "true";
          current.style.setProperty("--lift", "-6px");
        }
      }
      if (!current) return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      schedule();
    };

    const onPointerLeave = () => {
      if (!current) return;
      current.dataset.tilting = "false";
      current.style.removeProperty("--tilt-x");
      current.style.removeProperty("--tilt-y");
      current.style.removeProperty("--lift");
      current = null;
    };

    // ---- Wiring -------------------------------------------------------------
    const observer = new MutationObserver(() => watch());
    observer.observe(document.body, { childList: true, subtree: true });

    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave, { passive: true });
    window.addEventListener("blur", onPointerLeave);

    return () => {
      reveal.disconnect();
      observer.disconnect();
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("blur", onPointerLeave);
      if (frame) cancelAnimationFrame(frame);
      onPointerLeave();
    };
  }, [pathname]);

  return null;
}
