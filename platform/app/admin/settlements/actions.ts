"use server";

import { revalidatePath } from "next/cache";
import { currentUser } from "@/lib/auth";
import { paySettlement } from "@/lib/settlement-run";
import { writeAudit } from "@/lib/audit";

export async function paySettlementAction(formData: FormData) {
  const user = await currentUser();
  if (!user || user.role !== "admin") throw new Error("Administrator accounts only.");
  const settlementId = String(formData.get("settlement_id") ?? "");
  const reference = String(formData.get("reference") ?? "");
  const result = await paySettlement({ adminId: user.id, settlementId, paymentReference: reference });
  if (!result.ok) {
    throw new Error(result.error);
  }
  await writeAudit({
    action: "settlement.paid",
    actorId: user.id,
    actorRole: "admin",
    entityType: "settlement",
    entityId: settlementId,
    detail: { reference },
  });
  revalidatePath("/admin/settlements");
  revalidatePath("/manager/settlements");
}
