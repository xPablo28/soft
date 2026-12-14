import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { runMaintenance } from "@/lib/maintenance";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Administrator-triggered maintenance run (same job as the cron endpoint). */
export async function POST() {
  const admin = await currentUser();
  if (!admin || admin.role !== "admin") {
    return NextResponse.json({ error: "Administrator accounts only." }, { status: 403 });
  }
  const report = await runMaintenance();
  await writeAudit({
    action: "maintenance.run",
    actorId: admin.id,
    actorRole: "admin",
    entityType: "maintenance",
    entityId: null,
    detail: { ...report },
  });
  return NextResponse.json({ ok: true, report });
}
