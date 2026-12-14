/**
 * Money helpers. Every amount in the database and in application code is an
 * integer number of pesewas (1 GHS = 100 pesewas). Formatting only happens at
 * the edge, for display.
 */

export const CURRENCY = "GHS";

export function formatMoney(minor: number, options: { withSymbol?: boolean } = {}): string {
  const withSymbol = options.withSymbol ?? true;
  const value = (minor / 100).toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return withSymbol ? `GH₵${value}` : value;
}

/** Compact form used on cards: GH₵2,400 (no pesewas) or GH₵1,450.50 when needed. */
export function formatMoneyShort(minor: number): string {
  const ghs = minor / 100;
  const rounded = Math.round(ghs * 100) / 100;
  const hasPesewas = Math.abs(rounded - Math.round(rounded)) > 0.0001;
  return `GH₵${rounded.toLocaleString("en-GH", {
    minimumFractionDigits: hasPesewas ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

/** Parse a user-entered cedis amount ("1,250.50") into pesewas. */
export function parseMoneyToMinor(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const cleaned = String(input).replace(/[^0-9.\-]/g, "");
  if (!cleaned || cleaned === "-") return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 100);
}

/** Convert a minor-unit amount into a plain string for form inputs ("1450.00"). */
export function minorToInput(minor: number): string {
  return (minor / 100).toFixed(2);
}
