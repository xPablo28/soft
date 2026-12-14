import Link from "next/link";
import type { ReactNode } from "react";
import { statusTone, ui } from "@/lib/ui";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="display mt-2 text-[2.1rem] text-ink-950 sm:text-[2.7rem]">{title}</h1>
        {description && <p className={`${ui.body} mt-2 max-w-2xl`}>{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Badge({ status, label }: { status: string; label?: string }) {
  return <span className={`${ui.badge} ${statusTone(status)}`}>{label ?? status.replace(/_/g, " ")}</span>;
}

export function Stat({
  label,
  value,
  hint,
  emphasis,
}: {
  label: string;
  value: string;
  hint?: string;
  emphasis?: boolean;
}) {
  return (
    <div className={`${ui.cardTight} ${emphasis ? "border-flame-600/40 bg-flame-50/40" : ""}`}>
      <p className="text-xs font-medium text-ink-500">{label}</p>
      <p className="mt-1.5 text-xl font-semibold tracking-tight text-ink-950">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="border border-dashed border-line-strong bg-surface px-5 py-10 text-center">
      <p className="text-sm font-semibold text-ink-900">{title}</p>
      {description && <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-600">{description}</p>}
      {action && (
        <Link href={action.href} className={`${ui.btn} mt-4`}>
          {action.label}
        </Link>
      )}
    </div>
  );
}

export function Alert({ tone = "info", children }: { tone?: "info" | "error" | "success" | "warning"; children: ReactNode }) {
  const cls =
    tone === "error"
      ? ui.bannerError
      : tone === "success"
        ? ui.bannerSuccess
        : tone === "warning"
          ? "border border-amber-bg bg-amber-bg px-4 py-3 text-sm leading-relaxed text-amber-ink"
          : ui.banner;
  return (
    <div role={tone === "error" ? "alert" : undefined} className={cls}>
      {children}
    </div>
  );
}

export function Breadcrumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-xs text-ink-500">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((item, index) => (
          <li key={`${item.label}-${index}`} className="flex items-center gap-1.5">
            {item.href ? (
              <Link href={item.href} className="hover:text-flame-700">{item.label}</Link>
            ) : (
              <span className="text-ink-700">{item.label}</span>
            )}
            {index < items.length - 1 && <span aria-hidden="true">/</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function DefinitionList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="divide-y divide-line">
      {items.map((item) => (
        <div key={item.label} className="grid gap-1 py-2.5 sm:grid-cols-[minmax(0,11rem)_1fr] sm:gap-4">
          <dt className="text-xs text-ink-500">{item.label}</dt>
          <dd className="text-sm text-ink-900">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
