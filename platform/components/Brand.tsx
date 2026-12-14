import Link from "next/link";

/**
 * Wordmark. The mark is a simple pitched-roof outline around the brand initials:
 * it reads as accommodation without relying on illustration, and both the name
 * and initials come from configuration (NEXT_PUBLIC_BRAND_*).
 */
export function BrandMark({ short, size = 36 }: { short: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex shrink-0 items-center justify-center bg-flame-700 text-white"
      style={{ width: size, height: size, borderRadius: 10 }}
    >
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" fill="none">
        <path d="M8 19.5 20 9l12 10.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />
      </svg>
      <span className="relative pt-2 text-[13px] font-bold tracking-tight">{short}</span>
    </span>
  );
}

export function Brand({
  name,
  short,
  href = "/",
  subtitle,
  tone = "dark",
}: {
  name: string;
  short: string;
  href?: string;
  subtitle?: string;
  /** "light" is for the dark header bar: warm white wordmark on jet black. */
  tone?: "dark" | "light";
}) {
  const ink = tone === "light" ? "text-paper" : "text-ink-950";
  const quiet = tone === "light" ? "text-paper/55" : "text-ink-500";
  return (
    <Link href={href} aria-label={name} className="group flex shrink-0 items-center gap-2.5">
      <BrandMark short={short} />
      {/* The wordmark never wraps into a stack; on a small phone the badge
          carries the identity so the sign-up button still fits. */}
      <span className="hidden whitespace-nowrap leading-tight min-[480px]:block">
        <span className={`block text-sm font-semibold ${ink}`}>{name}</span>
        <span className={`hidden text-[11px] ${quiet} min-[420px]:block`}>
          {subtitle ?? "Student accommodation, Ghana"}
        </span>
      </span>
    </Link>
  );
}
