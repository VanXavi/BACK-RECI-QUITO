import { ConsoleLogger, type LogLevel } from '@nestjs/common';
import type { Env } from '../config/env.js';

/** Niveles de menor a mayor detalle; elegir uno activa también los anteriores. */
const ORDER = ['error', 'warn', 'log', 'debug', 'verbose'] as const;
type Level = (typeof ORDER)[number];

export function resolveLogLevel(env: Pick<Env, 'NODE_ENV' | 'LOG_LEVEL'>): Level {
  if (env.LOG_LEVEL) return env.LOG_LEVEL;
  return env.NODE_ENV === 'production' ? 'log' : env.NODE_ENV === 'test' ? 'error' : 'debug';
}

export function logLevelsFor(level: Level): LogLevel[] {
  return [...ORDER.slice(0, ORDER.indexOf(level) + 1), 'fatal'];
}

/** JSON en producción (para agregadores de logs); legible y con colores en desarrollo. */
export function resolveLogFormat(env: Pick<Env, 'NODE_ENV' | 'LOG_FORMAT'>): 'json' | 'pretty' {
  return env.LOG_FORMAT ?? (env.NODE_ENV === 'production' ? 'json' : 'pretty');
}

export function buildLogger(env: Pick<Env, 'NODE_ENV' | 'LOG_LEVEL' | 'LOG_FORMAT'>): ConsoleLogger {
  const json = resolveLogFormat(env) === 'json';
  return new ConsoleLogger({ logLevels: logLevelsFor(resolveLogLevel(env)), json, colors: !json });
}
