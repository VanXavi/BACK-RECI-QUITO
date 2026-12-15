import { SchedulerRegistry } from '@nestjs/schedule';
import type { TestApp } from '../helpers/create-app.js';

// El módulo decide en el import si carga el scheduler: hay que fijar la variable antes de importar la app.
process.env.JOBS_ENABLED = 'true';
const { createTestApp } = await import('../helpers/create-app.js');

describe('Maintenance jobs wiring (e2e)', () => {
  let t: TestApp;
  beforeAll(async () => { t = await createTestApp(); });
  afterAll(async () => t.close());

  it('registers the three cron jobs when JOBS_ENABLED=true', () => {
    const names = [...t.app.get(SchedulerRegistry).getCronJobs().keys()].sort();
    expect(names).toEqual(['expire-redemptions', 'purge-idempotency-keys', 'purge-tokens']);
  });
});
