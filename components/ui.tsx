import Link from "next/link";
import type { ReactNode } from "react";
import type { IntegrityStatus } from "@/lib/validation";

export function Card({
  title,
  description,
  actions,
  children,
  className = "",
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`border border-line bg-surface ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <div>
            {title && <h2 className="text-sm font-semibold text-ink-950">{title}</h2>}
            {description && <p className="mt-0.5 text-xs leading-relaxed text-ink-500">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

const integrityStyles: Record<IntegrityStatus, { label: string; className: string }> = {
  valid: { label: "Valid", className: "bg-forest-50 text-forest-800 border-forest-100" },
  review: { label: "Check", className: "bg-amber-bg text-amber-ink border-amber-bg" },
  invalid: { label: "Invalid", className: "bg-red-bg text-red-ink border-red-bg" },
};

export function IntegrityBadge({ status, issues }: { status: IntegrityStatus; issues?: string[] }) {
  const style = integrityStyles[status];
  return (
    <span
      title={issues && issues.length > 0 ? issues.join("; ") : undefined}
      className={`inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-medium ${style.className}`}
    >
      {style.label}
    </span>
  );
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="px-5 py-10 text-center">
      <p className="text-sm font-medium text-ink-800">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-ink-500">{description}</p>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  emphasis,
}: {
  label: string;
  value: string | number;
  hint?: string;
  emphasis?: boolean;
}) {
  return (
    <div className={`border p-4 ${emphasis ? "border-forest-100 bg-forest-50" : "border-line bg-surface"}`}>
      <p className={`text-xs font-medium ${emphasis ? "text-forest-700" : "text-ink-500"}`}>{label}</p>
      <p className="tabular mt-1.5 text-2xl font-semibold leading-none text-ink-950">{value}</p>
      {hint && <p className="mt-1.5 text-xs leading-snug text-ink-500">{hint}</p>}
    </div>
  );
}

export function ButtonLink({
  href,
  children,
  variant = "secondary",
  download,
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary";
  download?: boolean;
}) {
  const base =
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-sm px-3 text-xs font-medium transition-colors";
  const styles =
    variant === "primary"
      ? "bg-forest-700 text-white hover:bg-forest-800"
      : "border border-line-strong bg-surface text-ink-700 hover:border-ink-400 hover:text-ink-950";
  return (
    <Link href={href} className={`${base} ${styles}`} download={download} prefetch={false}>
      {children}
    </Link>
  );
}
