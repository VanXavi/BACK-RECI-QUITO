import { randomUUID } from 'node:crypto';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { getEnv } from '../config/env.js';

import { REQUEST_ID_HEADER, registerHttpLogging } from '../logging/http-logging.js';

/** Solo ids "seguros": evita inyección de líneas en los logs y cabeceras enormes. */
const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;

/** Adaptador Fastify compartido por `main.ts` y los tests: propaga o genera `x-request-id`. */
export function createFastifyAdapter(): FastifyAdapter {
  const adapter = new FastifyAdapter({
    requestIdHeader: false,
    // Tras un proxy/balanceador, `request.ip` es la IP real del cliente (X-Forwarded-For) y el throttler limita bien.
    trustProxy: getEnv().TRUST_PROXY,
    genReqId: (req: { headers: Record<string, string | string[] | undefined> }) => {
      const given = req.headers[REQUEST_ID_HEADER];
      const id = Array.isArray(given) ? given[0] : given;
      return id && SAFE_ID.test(id) ? id : randomUUID();
    },
  });
  registerHttpLogging(adapter.getInstance(), { adminHttp: getEnv().ADMIN_HTTP_LOG });
  return adapter;
}
