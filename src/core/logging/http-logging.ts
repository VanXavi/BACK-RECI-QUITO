import { Logger } from '@nestjs/common';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

const PROBES = /^\/(health|ready)(\?|$)/;

export const REQUEST_ID_HEADER = 'x-request-id';

type Caller = { id?: number; validator?: true } | undefined;

/**
 * `METHOD /ruta STATUS 12ms user=7 id=<request-id>`. Sin query (puede traer coordenadas),
 * sin cuerpos, cabeceras ni tokens.
 */
export function formatAccessLine(req: Pick<FastifyRequest, 'method' | 'url' | 'id'> & { user?: Caller }, status: number, ms: number): string {
  const who = req.user?.validator ? 'validator' : req.user?.id !== undefined ? `user=${req.user.id}` : 'anonymous';
  return `${req.method} ${req.url.split('?')[0]} ${status} ${Math.round(ms)}ms ${who} id=${req.id}`;
}

/**
 * Hooks de Fastify (cubren también rutas inexistentes, 401 del guard y 429 del throttler, que no llegan a los interceptores):
 * devuelven `x-request-id` y escriben una línea por petición. 2xx/3xx → log, 4xx → warn, 5xx → error.
 */
export function registerHttpLogging(fastify: FastifyInstance): void {
  const logger = new Logger('HTTP');
  fastify.addHook('onRequest', (req: FastifyRequest, reply: FastifyReply, done) => {
    void reply.header(REQUEST_ID_HEADER, req.id);
    done();
  });
  fastify.addHook('onResponse', (req: FastifyRequest, reply: FastifyReply, done) => {
    // Las sondas llegan cada pocos segundos: solo se registran si fallan.
    if (PROBES.test(req.url) && reply.statusCode < 400) return done();
    const line = formatAccessLine(req as never, reply.statusCode, reply.elapsedTime);
    if (reply.statusCode >= 500) logger.error(line);
    else if (reply.statusCode >= 400) logger.warn(line);
    else logger.log(line);
    done();
  });
}
