# Módulo `maintenance`

Tareas periódicas **dentro del proceso** (`@nestjs/schedule`). Pensado para **una sola instancia**: no hay Redis, colas ni locks. Si algún día hay varias instancias, todas ejecutarían las tareas y habría que añadir un lock (`@nestjs/locks`) o mover el job.

| Tarea | Cuándo (hora de Ecuador) | Qué hace |
| --- | --- | --- |
| `expire-redemptions` | cada hora | Marca `EXPIRED` los canjes `ACTIVE` con `expires_at` vencido. **No** devuelve PUNTOS. |
| `purge-tokens` | 03:30 | Borra refresh tokens de familias expiradas y las familias revocadas que ya no tienen tokens. Una familia revocada con tokens vivos se conserva (detección de reuso intacta). |
| `purge-idempotency-keys` | 03:40 | Borra claves de idempotencia de más de 24 h. |

## Reglas

- Cada tarea es un `UPDATE`/`DELETE` atómico e idempotente: un solape o un reinicio a mitad no causa daño.
- Un fallo se registra (`error`) y no tumba el proceso ni cancela la siguiente ejecución. Se loguea en `log` solo si hubo cambios; si no, en `debug`.
- `JOBS_ENABLED=false` no carga el scheduler (los tests lo apagan). Los métodos públicos (`expireRedemptions()`, `purgeExpiredTokens()`, `purgeIdempotencyKeys()`) se pueden llamar directamente y devuelven las filas afectadas.
- Aunque el job no haya corrido, un canje vencido ya no se puede validar ni cuenta como activo (se comprueba `expires_at` en las consultas).

## Pruebas

`maintenance.service.spec.ts` (envoltorios, logs), `test/integration/maintenance.service.int-spec.ts` (SQL real) y `test/e2e/maintenance.e2e-spec.ts` (registro de los tres crons).
