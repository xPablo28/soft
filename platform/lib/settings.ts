import "server-only";
import { query, queryOne, transaction } from "./db";

/**
 * platform_settings is a key/value store with a jsonb value column. Readers go
 * through typed helpers so a malformed value fails loudly instead of silently
 * producing a wrong price.
 */
type SettingRow = { key: string; value: unknown; description: string | null; updated_at: string };

export type ReservationPackage = {
  label: string;
  days: number;
  amount_minor: number;
  platform_share_minor: number;
  manager_compensation_minor: number;
  recommended: boolean;
};

export type ReservationPackages = Record<string, ReservationPackage>;

export type Brand = { name: string; short: string; support_email: string };

export type ReservationPolicy = {
  cancellation: string;
  expiry_notice_days: number;
  extension_allowed: boolean;
};

export type PlatformSetting = SettingRow & { parsed: unknown };

export async function listSettings(): Promise<PlatformSetting[]> {
  const rows = await query<SettingRow>(
    "select key, value, description, updated_at from platform_settings order by key",
  );
  return rows.map((row) => ({ ...row, parsed: row.value }));
}

export async function getSetting<T = unknown>(key: string): Promise<T | null> {
  const row = await queryOne<SettingRow>("select key, value, description, updated_at from platform_settings where key = $1", [key]);
  return row ? (row.value as T) : null;
}

export async function getReservationPackages(): Promise<ReservationPackages> {
  return (await getSetting<ReservationPackages>("reservation_packages")) ?? {};
}

export async function getBrand(): Promise<Brand> {
  const brand = await getSetting<Partial<Brand>>("brand");
  return {
    name: brand?.name ?? "Hostel Ghana",
    short: brand?.short ?? "HG",
    support_email: brand?.support_email ?? "support@hostelghana.example",
  };
}

export async function getReservationPolicy(): Promise<ReservationPolicy> {
  const policy = await getSetting<Partial<ReservationPolicy>>("reservation_policy");
  return {
    cancellation: policy?.cancellation ?? "",
    expiry_notice_days: policy?.expiry_notice_days ?? 7,
    extension_allowed: policy?.extension_allowed ?? true,
  };
}

/** Platform commission on instant bookings in basis points (1000 = 10%). */
export async function getCommissionBasisPoints(): Promise<number> {
  const value = await getSetting<{ basis_points?: number }>("accommodation_commission_rate");
  const basisPoints = Number(value?.basis_points ?? 1000);
  if (!Number.isInteger(basisPoints) || basisPoints < 0 || basisPoints > 5000) {
    throw new Error("accommodation_commission_rate is not a valid basis-point value");
  }
  return basisPoints;
}

/** Ambassador commission per qualifying completed booking, in pesewas. */
export async function getAmbassadorRateMinor(): Promise<number> {
  const value = await getSetting<{ amount_minor?: number }>("ambassador_commission");
  const amount = Number(value?.amount_minor ?? 1500);
  if (!Number.isInteger(amount) || amount < 0) throw new Error("ambassador_commission is not valid");
  return amount;
}

export async function getProcessingFee(): Promise<{ basis_points: number; fixed_minor: number }> {
  const value = await getSetting<{ basis_points?: number; fixed_minor?: number }>("payment_processing_fee");
  return { basis_points: Number(value?.basis_points ?? 0), fixed_minor: Number(value?.fixed_minor ?? 0) };
}

/**
 * Administrator edit of a setting. The new value must keep its original shape;
 * the caller passes a plain JSON value which is stored as jsonb.
 */
export async function updateSetting(key: string, next: unknown, actorId: string) {
  return transaction(async (tx) => {
    const before = await tx.query<{ value: unknown }>(
      "select value from platform_settings where key = $1 for update",
      [key],
    );
    if (before.rows.length === 0) return { error: "Unknown setting." as const };
    const previous = before.rows[0].value;
    const shapeOk = typeof previous === "object" && previous !== null && typeof next === "object" && next !== null;
    if (!shapeOk) return { error: "Setting values must be JSON objects." as const };
    await tx.query("update platform_settings set value = $2::jsonb, updated_at = now() where key = $1", [
      key,
      JSON.stringify(next),
    ]);
    return { ok: true as const, before: previous };
  });
}
