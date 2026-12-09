import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { updateSetting } from "@/lib/settings";
import { writeAudit } from "@/lib/audit";
import { validatePackages, validateCommission, validateAmbassadorRate, validatePolicy, validateBrand } from "@/lib/settings-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALIDATORS: Record<string, (value: unknown) => string | null> = {
  reservation_packages: validatePackages,
  accommodation_commission_rate: validateCommission,
  ambassador_commission: validateAmbassadorRate,
  reservation_policy: validatePolicy,
  brand: validateBrand,
  payment_processing_fee: (value) => {
    const fee = value as { basis_points?: unknown; fixed_minor?: unknown };
    if (typeof fee?.basis_points !== "number" || fee.basis_points < 0 || fee.basis_points > 2000) {
      return "Processing fee basis points must be between 0 and 2000.";
    }
    if (typeof fee.fixed_minor !== "number" || fee.fixed_minor < 0) return "Fixed fee must be a non-negative number.";
    return null;
  },
};

export async function POST(request: Request) {
  const admin = await currentUser();
  if (!admin || admin.role !== "admin") {
    return NextResponse.json({ error: "Administrator accounts only." }, { status: 403 });
  }
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const key = String(body.key ?? "");
  const validator = VALIDATORS[key];
  if (!validator) return NextResponse.json({ error: "That setting cannot be edited here." }, { status: 400 });

  const problem = validator(body.value);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const result = await updateSetting(key, body.value, admin.id);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });

  await writeAudit({
    action: "settings.updated",
    actorId: admin.id,
    actorRole: "admin",
    entityType: "platform_setting",
    entityId: key,
    detail: { before: result.before, after: body.value },
  });

  return NextResponse.json({ ok: true });
}
