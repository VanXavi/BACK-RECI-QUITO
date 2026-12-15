import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { HealthIndicatorService } from '@nestjs/terminus';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../../core/database/schema/index.js';

type Db = NodePgDatabase<typeof schema>;

/** `SELECT 1` con tope de tiempo: una BD colgada debe contestar «no listo», no dejar la sonda esperando. */
@Injectable()
export class DatabaseIndicator {
  constructor(
    @InjectDrizzle() private readonly db: Db,
    private readonly indicators: HealthIndicatorService,
  ) {}

  async check(key = 'database', timeoutMs = 2000) {
    const session = this.indicators.check(key);
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.db.execute(sql`select 1`),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`timeout after ${timeoutMs}ms`)), timeoutMs);
        }),
      ]);
      return session.up();
    } catch (error) {
      return session.down({ message: error instanceof Error ? error.message : 'unreachable' });
    } finally {
      clearTimeout(timer);
    }
  }
}
