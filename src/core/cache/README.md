# `core/cache`

Caché **en memoria del proceso** (`@nestjs/cache-manager`, almacén por defecto, máx. 500 entradas). `CacheService.getOrLoad(grupo, clave, ttlMs, loader)` y `invalidate(grupo)`.

## Qué se cachea

| Dato | TTL | Clave |
| --- | --- | --- |
| Catálogo de recompensas activas (`RewardsRepository.listActive`; lo usan el catálogo y el dashboard) | 60 s | categoría |
| Estaciones **sin coordenadas** (`StationsRepository.list`) | 5 min | zona + estado |

La lista de estaciones con `lat`/`lng`/`radius_km` depende del usuario y **no** se cachea. **Nunca** se cachea nada por usuario (saldo, canjes, entregas, perfil).

## Reglas

- `CACHE_ENABLED=false` la desactiva (los tests la apagan; la prueba de integración `catalog-cache.int-spec.ts` la enciende).
- Los repositorios reciben `CacheService` como dependencia **opcional**: sin ella consultan siempre la base.
- `repository.invalidate()` olvida el grupo; se usará desde un futuro panel de administración. Mientras tanto basta el TTL.
- Las cargas que fallan no se cachean.
- **Es por proceso.** Con más de una instancia cada una tendría su caché y verían datos distintos hasta que expire el TTL: en ese caso hay que pasar a Redis.
