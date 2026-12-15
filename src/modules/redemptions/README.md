# Módulo `redemptions`

Canje de PUNTOS por QR y cupones **irrepetibles**, consulta de los canjes del usuario y su consumo.

## Endpoints (`/api/v1/redemptions`)

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| POST | `/` | Bearer | Canjea `{ reward_id }`. 201 con `redemption_id`, `unique_uuid`, `qr_payload`/`coupon_code`, `points_spent`, `new_points_balance`. 404 recompensa inexistente/inactiva; 422 saldo insuficiente. |
| GET | `/?status=&reward_id=` | Bearer | Canjes propios, más recientes primero. |
| GET | `/:id` | Bearer | Un canje propio (404 si es de otro usuario). |
| PATCH | `/:id/mark-used` | Bearer **o** `X-Validator-Key` | `ACTIVE` → `USED`. 409 si ya fue usado/expiró. |

## Reglas

- **Misma recompensa N veces**: cada canje es una fila con su propio UUID v4; nunca se sobrescriben.
- **QR (`QR_TICKET`)**: `qr_payload = RQ-METRO|{redemption_id}|{unique_uuid}|{hmac_12}`. `qr_signature` guarda el HMAC-SHA256 completo (64 hex) con `AUTH_SECRET`; el id real entra en la firma (se inserta y se firma en la misma transacción).
- **Cupón (`COUPON_CODE`)**: 10 caracteres = 8 letras (sin `I`, `O`) + 2 números (sin `0`, `1`) en posiciones aleatorias, con `crypto.randomInt`; se comprueba que no exista y `UNIQUE` lo respalda (ante una colisión entre usuarios la transacción se reintenta).
- **Concurrencia**: `db.transaction` + `SELECT ... FOR UPDATE` sobre el usuario. Pulsar «Canjear» varias veces seguidas nunca deja saldo negativo ni descuenta de más. Se asienta `SPEND_REDEMPTION` (negativo) en `point_transactions`.
- **mark-used atómico**: `UPDATE ... WHERE status = 'ACTIVE'`; de varios escaneos simultáneos solo uno gana. El dueño solo marca los suyos.
- **Validador**: `X-Validator-Key` (variable `VALIDATOR_API_KEY`, opcional, ≥16 caracteres) solo autentica `PATCH /redemptions/:id/mark-used`; en cualquier otra ruta es ignorada. Sin la variable, el validador está desactivado.
- **Caducidad**: cada canje recibe `expires_at = ahora + REDEMPTION_TTL_DAYS` (30 por defecto). Un canje vencido no se puede consumir (409 «expired at …»), deja de contarse como activo en el perfil y el catálogo, y los PUNTOS **no** se devuelven. Un job de mantenimiento lo marcará `EXPIRED`.
- **Idempotencia**: cabecera opcional `Idempotency-Key` (8-64 caracteres) en `POST /redemptions`. Misma clave y misma recompensa → se devuelve el canje original sin gastar de nuevo; misma clave con otra recompensa → 422; clave mal formada → 422. La clave se guarda en Postgres (`idempotency_keys`) **en la misma transacción** del canje, por lo que un fallo no la consume y un reinicio no la pierde. Sin cabecera todo funciona como antes.

## Archivos

`controllers/`, `services/redemptions.service.ts` (transacción de canje y mark-used), `repositories/` (lecturas con join a `rewards`), `providers/validator-key.provider.ts`, `utils/codes.ts` (cupón, QR y firmas), `schemas/`, `redemptions.docs.ts`.

## Pruebas

Unitarias junto al código (`codes`, schemas, provider, controlador); `test/integration/redemptions.service.int-spec.ts` (concurrencia, rollback, saldo, mark-used) y `test/e2e/redemptions.e2e-spec.ts` (flujo HTTP completo).
