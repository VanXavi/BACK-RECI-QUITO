import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq, inArray, isNotNull, and } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getEnv } from '../../../core/config/env.js';
import * as schema from '../../../core/database/schema/index.js';
import { users } from '../../../core/database/schema/index.js';

type Db = NodePgDatabase<typeof schema>;

export type ProvisionResult = { created: number; promoted: number; passwordsReset: number; demoted: number };

/**
 * Sincroniza los administradores con `ADMIN_EMAILS` / `ADMIN_PASSWORD` en cada arranque (idempotente):
 * crea o promueve los correos de la lista, restablece su contraseña solo si difiere y quita el rol (y las sesiones)
 * a quien ya no esté. Nunca registra correos ni contraseñas.
 */
@Injectable()
export class AdminProvisioningService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminProvisioningService.name);

  constructor(
    @InjectDrizzle() private readonly db: Db,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const result = await this.sync();
    const { created, promoted, passwordsReset, demoted } = result;
    if (created + promoted + passwordsReset + demoted === 0) return;
    const message = `Admins synced created=${created} promoted=${promoted} passwordsReset=${passwordsReset} demoted=${demoted}`;
    if (demoted > 0) this.logger.warn(message);
    else this.logger.log(message);
  }

  async sync(): Promise<ProvisionResult> {
    const { ADMIN_EMAILS: emails, ADMIN_PASSWORD: password } = getEnv();
    const result: ProvisionResult = { created: 0, promoted: 0, passwordsReset: 0, demoted: 0 };
    const demotedIds: number[] = [];

    // El hash es costoso (scrypt): se calcula una sola vez y solo si hace falta.
    let newHash: string | undefined;
    const hashPassword = async () => (newHash ??= await this.hasher.hash(password!));

    await this.db.transaction(async (tx) => {
      for (const email of emails) {
        const [existing] = await tx.select().from(users).where(eq(users.email, email));
        if (!existing) {
          await tx.insert(users).values({
            name: email.split('@')[0]!.slice(0, 120),
            email,
            password: await hashPassword(),
            isAdmin: true,
          });
          result.created++;
          continue;
        }
        const patch: Partial<typeof users.$inferInsert> = {};
        if (existing.isAdmin !== true) {
          patch.isAdmin = true;
          result.promoted++;
        }
        if (!(await this.hasher.verify(password!, existing.password))) {
          patch.password = await hashPassword();
          result.passwordsReset++;
        }
        if (Object.keys(patch).length > 0) {
          await tx.update(users).set({ ...patch, updatedAt: new Date() }).where(eq(users.id, existing.id));
        }
      }

      const stale = await tx.select({ id: users.id, email: users.email }).from(users).where(isNotNull(users.isAdmin));
      for (const row of stale) {
        if (emails.includes(row.email)) continue;
        demotedIds.push(row.id);
      }
      if (demotedIds.length > 0) {
        await tx.update(users).set({ isAdmin: null, updatedAt: new Date() }).where(and(inArray(users.id, demotedIds)));
        result.demoted = demotedIds.length;
      }
    });

    // Fuera de la transacción: quien pierde el rol pierde también sus sesiones abiertas.
    for (const id of demotedIds) await this.tokens.revokeAll(String(id));
    return result;
  }
}
