import { adminAuditLog } from './schema/index.js';

/** Cualquier transacción o conexión de drizzle (solo necesitamos `insert`). */
type Insertable = { insert: (table: typeof adminAuditLog) => { values: (v: typeof adminAuditLog.$inferInsert) => PromiseLike<unknown> } };

export type AuditEntry = {
  adminId: number;
  action: 'create' | 'update' | 'delete';
  entity: string;
  entityId?: string | number | null;
  before?: unknown;
  after?: unknown;
};

/** Anota un cambio hecho desde el panel. Se llama **dentro** de la misma transacción que el cambio. */
export async function recordAudit(tx: Insertable, entry: AuditEntry): Promise<void> {
  await tx.insert(adminAuditLog).values({
    adminId: entry.adminId,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId == null ? null : String(entry.entityId),
    before: entry.before ?? null,
    after: entry.after ?? null,
  });
}
