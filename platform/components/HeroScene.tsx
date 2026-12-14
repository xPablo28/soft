"use client";

import Link from "next/link";
import { useRef } from "react";

type ScenePhoto = {
  slug: string;
  photoId: string;
  name: string;
  area: string;
  city: string;
  price: string | null;
  distance: string | null;
};

/**
 * The hero's perspective stage.
 *
 * Three photographic plates sit at different depths on one perspective plane.
 * Pointing at the stage rotates the whole group a few degrees and the plates
 * separate slightly; clicking a plate opens that hostel. Without a pointer, or
 * with reduced motion, the plates simply rest at their default angles.
 */
export function HeroScene({ photos, rooms }: { photos: ScenePhoto[]; rooms: number }) {
  const stage = useRef<HTMLDivElement>(null);
  const front = photos[0] ?? null;
  const left = photos[1] ?? null;
  const right = photos[2] ?? photos[1] ?? null;

  function point(event: React.PointerEvent) {
    const node = stage.current;
    if (!node) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const rect = node.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    node.style.setProperty("--scene-y", `${(x * 12).toFixed(2)}deg`);
    node.style.setProperty("--scene-x", `${(-y * 9).toFixed(2)}deg`);
    node.dataset.active = "true";
  }

  function reset() {
    const node = stage.current;
    if (!node) return;
    node.style.removeProperty("--scene-y");
    node.style.removeProperty("--scene-x");
    node.dataset.active = "false";
  }

  if (!front) {
    return (
      <div className="flex aspect-[4/3] w-full items-center justify-center border border-line bg-surface text-sm text-ink-500">
        Photographs appear here as hostels are approved.
      </div>
    );
  }

  return (
    <div
      ref={stage}
      data-active="false"
      onPointerMove={point}
      onPointerLeave={reset}
      className="scene stage relative mx-auto w-full max-w-[31rem] select-none"
      aria-label="Recently approved hostels"
    >
      {/* Depth backdrop: a dashed ring and a solid ring on the same plane. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="orbit orbit-dashed h-[104%] w-[104%]" />
        <div className="orbit absolute h-[84%] w-[84%]" />
      </div>

      {/* Back plates */}
      {left && (
        <Link
          href={`/hostels/${left.slug}`}
          tabIndex={-1}
          aria-hidden="true"
          className="plate plate-left absolute left-0 top-10 hidden w-[42%] border border-line bg-surface shadow-[0_22px_50px_-30px_rgb(15_27_45/0.6)] sm:block"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/hostels/photo/${left.photoId}?v=2`}
            alt=""
            className="aspect-[4/3] w-full object-cover"
            loading="lazy"
          />
          <span className="block bg-surface px-2 py-1.5 text-[11px] font-medium text-ink-700">{left.area}</span>
        </Link>
      )}
      {right && (
        <Link
          href={`/hostels/${right.slug}`}
          tabIndex={-1}
          aria-hidden="true"
          className="plate plate-right absolute right-0 top-16 hidden w-[42%] border border-line bg-surface shadow-[0_22px_50px_-30px_rgb(15_27_45/0.6)] sm:block"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/hostels/photo/${right.photoId}?v=2`}
            alt=""
            className="aspect-[4/3] w-full object-cover"
            loading="lazy"
          />
          <span className="block bg-surface px-2 py-1.5 text-[11px] font-medium text-ink-700">{right.city}</span>
        </Link>
      )}

      {/* Front plate carries the real link and the real listing. */}
      <Link
        href={`/hostels/${front.slug}`}
        className="plate plate-front relative z-10 ml-auto mr-auto block w-[74%] border border-line bg-surface shadow-[0_36px_80px_-40px_rgb(15_27_45/0.65)] sm:w-[68%]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/api/hostels/photo/${front.photoId}?v=2`}
          alt={`${front.name} in ${front.area}`}
          className="aspect-[4/3] w-full object-cover"
        />
        <span className="block px-3 py-2.5">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-semibold text-ink-950">{front.name}</span>
            <span className="shrink-0 rounded-sm bg-flame-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-flame-800">
              Verified
            </span>
          </span>
          <span className="mt-0.5 block text-[11px] text-ink-600">
            {front.area}, {front.city}
            {front.distance ? ` · ${front.distance} km from campus` : ""}
          </span>
        </span>
      </Link>

      {/* Floating chips read from the same data, never invented numbers. */}
      <div
        aria-hidden="true"
        className="float-chip absolute -left-10 top-1 z-20 hidden border border-line bg-surface px-3 py-2 shadow-[0_18px_36px_-24px_rgb(15_27_45/0.55)] sm:block"
        style={{ "--float-delay": "0ms" } as React.CSSProperties}
      >
        <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-500">Rooms free</p>
        <p className="text-base font-semibold text-ink-950">{rooms}</p>
      </div>

      {front.price && (
        <div
          aria-hidden="true"
          className="float-chip absolute -right-10 bottom-10 z-20 hidden border border-line bg-surface px-3 py-2 shadow-[0_18px_36px_-24px_rgb(15_27_45/0.55)] sm:block"
          style={{ "--float-delay": "1400ms" } as React.CSSProperties}
        >
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-500">From, per year</p>
          <p className="text-base font-semibold text-flame-800">{front.price}</p>
        </div>
      )}

      <style>{`
        .scene {
          perspective: 1200px;
          perspective-origin: 50% 50%;
          --scene-x: 0deg;
          --scene-y: 0deg;
        }
        .scene .plate {
          transform-style: preserve-3d;
          will-change: transform;
          transition: transform 500ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .scene .plate-front {
          transform: rotateX(var(--scene-x)) rotateY(var(--scene-y)) translateZ(18px);
        }
        .scene .plate-left {
          transform: translate3d(0, 0, -70px) rotateY(14deg) rotateX(3deg);
        }
        .scene .plate-right {
          transform: translate3d(0, 0, -110px) rotateY(-16deg) rotateX(-3deg);
        }
        .scene[data-active="true"] .plate-left {
          transform: translate3d(-8px, 0, -46px) rotateY(19deg) rotateX(4deg);
        }
        .scene[data-active="true"] .plate-right {
          transform: translate3d(8px, 0, -84px) rotateY(-21deg) rotateX(-4deg);
        }
        @media (prefers-reduced-motion: reduce) {
          .scene .plate,
          .scene[data-active="true"] .plate-left,
          .scene[data-active="true"] .plate-right {
            transform: none;
          }
        }
      `}</style>
    </div>
  );
}
