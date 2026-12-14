/**
 * Validation for administrator-editable settings.
 *
 * These guardrails exist because reservation prices, the internal split and the
 * ambassador rate drive real payments. A malformed value must be rejected
 * before it reaches the database.
 */

const PACKAGE_CODES = ["one_week", "two_weeks", "one_month"];

export function validatePackages(value: unknown): string | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return "Reservation packages must be an object keyed by package code.";
  }
  const packages = value as Record<string, unknown>;
  for (const code of PACKAGE_CODES) {
    const entry = packages[code] as Record<string, unknown> | undefined;
    if (!entry) return `Package ${code} is missing.`;
    if (typeof entry.label !== "string" || entry.label.trim().length === 0) return `Package ${code} needs a label.`;
    if (![7, 14, 30].includes(Number(entry.days))) return `Package ${code} must be 7, 14 or 30 days.`;
    for (const field of ["amount_minor", "platform_share_minor", "manager_compensation_minor"]) {
      const amount = Number(entry[field]);
      if (!Number.isInteger(amount) || amount < 0) return `Package ${code}: ${field} must be a whole number of pesewas.`;
    }
    const amount = Number(entry.amount_minor);
    const platform = Number(entry.platform_share_minor);
    const compensation = Number(entry.manager_compensation_minor);
    if (platform + compensation !== amount) {
      return `Package ${code}: the platform share plus manager compensation must equal the amount the student pays.`;
    }
    if (compensation > 0 && Number(entry.days) !== 30) {
      return `Package ${code}: manager compensation is only paid on one-month (30 day) reservations.`;
    }
    if (typeof entry.recommended !== "boolean") return `Package ${code}: recommended must be true or false.`;
  }
  const recommended = PACKAGE_CODES.filter((code) => (packages[code] as Record<string, unknown>).recommended === true);
  if (recommended.length > 1) return "Only one package can be marked as recommended.";
  return null;
}

export function validateCommission(value: unknown): string | null {
  const rate = value as { basis_points?: unknown };
  if (typeof rate?.basis_points !== "number" || !Number.isInteger(rate.basis_points)) {
    return "Commission must be a whole number of basis points.";
  }
  if (rate.basis_points < 0 || rate.basis_points > 3000) return "Commission must be between 0% and 30%.";
  return null;
}

export function validateAmbassadorRate(value: unknown): string | null {
  const rate = value as { amount_minor?: unknown };
  if (typeof rate?.amount_minor !== "number" || !Number.isInteger(rate.amount_minor)) {
    return "The ambassador commission must be a whole number of pesewas.";
  }
  if (rate.amount_minor < 0 || rate.amount_minor > 10_000) {
    return "The ambassador commission must be between GH₵0 and GH₵100.";
  }
  return null;
}

export function validatePolicy(value: unknown): string | null {
  const policy = value as { cancellation?: unknown; expiry_notice_days?: unknown; extension_allowed?: unknown };
  if (typeof policy?.cancellation !== "string" || policy.cancellation.trim().length < 40) {
    return "The cancellation policy needs a full sentence.";
  }
  if (!Number.isInteger(policy.expiry_notice_days) || Number(policy.expiry_notice_days) < 1 || Number(policy.expiry_notice_days) > 60) {
    return "Expiry notice days must be between 1 and 60.";
  }
  if (typeof policy.extension_allowed !== "boolean") return "extension_allowed must be true or false.";
  return null;
}

export function validateBrand(value: unknown): string | null {
  const brand = value as { name?: unknown; short?: unknown; support_email?: unknown };
  if (typeof brand?.name !== "string" || brand.name.trim().length < 2) return "Brand name is too short.";
  if (typeof brand.short !== "string" || brand.short.trim().length < 1) return "Brand short name is required.";
  if (typeof brand.support_email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(brand.support_email)) {
    return "Enter a valid support email address.";
  }
  return null;
}
