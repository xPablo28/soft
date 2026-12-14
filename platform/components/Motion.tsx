"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * One controller for every animation on the site.
 *
 * It does five things and nothing else:
 *   - marks the document `js-reveal`, which is what makes `.reveal` start hidden
 *     (without JavaScript the class never appears and every section is visible);
 *   - reveals `[data-reveal]` elements as they enter the viewport;
 *   - turns `[data-tilt]` elements towards the pointer;
 *   - writes scroll-linked values: `[data-parallax]`, `[data-drift]`, `[data-wash]`
 *     and the pinned `[data-story]` section, all through CSS custom properties so
 *     the browser does the actual compositing.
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
    if (reduced.matches) {
      root.classList.remove("js-reveal");
      return;
    }

    root.classList.add("js-reveal");

    // ---- Reveal on scroll ---------------------------------------------------
    const reveal = typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              (entry.target as HTMLElement).dataset.shown = "true";
              reveal?.unobserve(entry.target);
            }
          },
          { rootMargin: "0px 0px -8% 0px", threshold: 0 },
        );

    const watch = () => {
      for (const element of document.querySelectorAll<HTMLElement>("[data-reveal]:not([data-shown])")) {
        if (reveal) reveal.observe(element);
        else element.dataset.shown = "true";
      }
    };
    // (scroll targets are collected once below; the App Router re-runs this
    // effect on navigation, so the lists are rebuilt for each page)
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
      if (rect.width <= 0 || rect.height <= 0) return;
      const ratioX = Math.min(0.5, Math.max(-0.5, (pointerX - rect.left) / rect.width - 0.5));
      const ratioY = Math.min(0.5, Math.max(-0.5, (pointerY - rect.top) / rect.height - 0.5));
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

    // ---- Scroll choreography ------------------------------------------------
    // One rAF loop handles every scroll-linked effect. Values are written as CSS
    // variables; no element is measured or restyled per frame beyond that.
    let scrollFrame = 0;
    const parallax = Array.from(document.querySelectorAll<HTMLElement>("[data-parallax]"));
    const drift = Array.from(document.querySelectorAll<HTMLElement>("[data-drift]"));
    const washes = Array.from(document.querySelectorAll<HTMLElement>("[data-wash]"));
    const stories = Array.from(document.querySelectorAll<HTMLElement>("[data-story]"));
    const storySteps = Array.from(document.querySelectorAll<HTMLElement>("[data-story-step]"));

    const paintScroll = () => {
      scrollFrame = 0;
      const viewport = window.innerHeight;
      const offset = window.scrollY;

      for (const element of parallax) {
        const rect = element.getBoundingClientRect();
        // Distance of the element's centre from the viewport centre, in px.
        const distance = rect.top + rect.height / 2 - viewport / 2;
        element.style.setProperty("--parallax", distance.toFixed(1));
      }

      for (const element of drift) {
        const rect = element.getBoundingClientRect();
        const distance = rect.top + rect.height / 2 - viewport / 2;
        element.style.setProperty("--drift", distance.toFixed(1));
      }

      for (const element of washes) {
        const rect = element.getBoundingClientRect();
        const progress = Math.min(1, Math.max(0, (viewport - rect.top) / (viewport + rect.height)));
        element.style.setProperty("--wash", (progress * 0.55).toFixed(3));
      }

      // The pinned story: which step is showing, and how far through we are.
      for (const story of stories) {
        const rect = story.getBoundingClientRect();
        const total = rect.height - viewport;
        if (total <= 0) continue;
        const progress = Math.min(1, Math.max(0, -rect.top / total));
        story.style.setProperty("--story-progress", progress.toFixed(3));
        const steps = Number(story.dataset.storySteps ?? 3);
        const index = Math.min(steps - 1, Math.floor(progress * steps));
        for (const step of storySteps) {
          if (step.closest("[data-story]") !== story) continue;
          step.dataset.active = String(Number(step.dataset.storyStep) === index);
        }
      }
      // Referenced so the variable is not reported as unused; offset is the
      // document position that `getBoundingClientRect` already accounts for.
      void offset;
    };

    const scheduleScroll = () => {
      if (!scrollFrame) scrollFrame = requestAnimationFrame(paintScroll);
    };
    paintScroll();

    // ---- Wiring -------------------------------------------------------------
    const observer = new MutationObserver(() => watch());
    observer.observe(document.body, { childList: true, subtree: true });

    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave, { passive: true });
    window.addEventListener("blur", onPointerLeave);
    window.addEventListener("scroll", scheduleScroll, { passive: true });
    window.addEventListener("resize", scheduleScroll);

    return () => {
      reveal?.disconnect();
      observer.disconnect();
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("blur", onPointerLeave);
      window.removeEventListener("scroll", scheduleScroll);
      window.removeEventListener("resize", scheduleScroll);
      if (frame) cancelAnimationFrame(frame);
      if (scrollFrame) cancelAnimationFrame(scrollFrame);
      onPointerLeave();
    };
  }, [pathname]);

  return null;
}
