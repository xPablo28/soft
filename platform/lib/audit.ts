import "server-only";
import { query } from "./db";

/** Append-only audit trail. Never throws into the calling flow. */
export async function writeAudit(input: {
  action: string;
  actorId?: string | null;
  actorRole?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  detail?: Record<string, unknown>;
  ipHash?: string | null;
}): Promise<void> {
  try {
    await query(
      `insert into audit_logs (actor_id, actor_role, action, entity_type, entity_id, detail, ip_hash)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [
        input.actorId ?? null,
        input.actorRole ?? null,
        input.action,
        input.entityType ?? null,
        input.entityId ?? null,
        JSON.stringify(input.detail ?? {}),
        input.ipHash ?? null,
      ],
    );
  } catch (error) {
    console.error("[audit] failed to write entry", input.action, (error as Error).message);
  }
}
