import { Inject, Injectable } from '@nestjs/common';
import { Cache } from '@nestjs/cache-manager';
import { getEnv } from '../config/env.js';

/**
 * Caché **en memoria del proceso** para datos globales y de lectura frecuente (catálogo, estaciones).
 * Nunca para datos por usuario (saldo, canjes, entregas). Con una sola instancia es coherente;
 * con varias habría que pasar a un almacén compartido (Redis).
 *
 * `CACHE_ENABLED=false` la desactiva (los tests la apagan para no ver datos viejos).
 */
@Injectable()
export class CacheService {
  /** Claves por grupo, para invalidar un grupo completo sin enumerar el almacén. */
  private readonly groups = new Map<string, Set<string>>();

  constructor(@Inject(Cache) private readonly cache: Cache) {}

  /** Devuelve el valor cacheado o lo carga y guarda `ttlMs`. Las cargas en vuelo de una misma clave se comparten. */
  async getOrLoad<T>(group: string, key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
    if (!getEnv().CACHE_ENABLED) return loader();
    const full = `${group}:${key}`;
    const hit = await this.cache.get<T>(full);
    if (hit !== undefined && hit !== null) return hit;

    const value = await loader();
    await this.cache.set(full, value, ttlMs);
    let keys = this.groups.get(group);
    if (!keys) this.groups.set(group, (keys = new Set()));
    keys.add(full);
    return value;
  }

  /** Olvida todo el grupo (p. ej. tras editar el catálogo). */
  async invalidate(group: string): Promise<void> {
    const keys = this.groups.get(group);
    if (!keys) return;
    this.groups.delete(group);
    await Promise.all([...keys].map((k) => this.cache.del(k)));
  }
}
