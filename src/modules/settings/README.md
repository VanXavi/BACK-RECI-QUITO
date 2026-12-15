# Módulo `settings`

Configuración **editable desde el panel** que antes estaba fija en el código. Lo consumen `recycling` (entregas), `redemptions` (caducidad), `weather` (bono y zona) y `admin` (edición). No expone endpoints propios: se edita por `/api/v1/admin/*`.

| Qué | Dónde se guarda | Valor inicial (migración `0007`) |
| --- | --- | --- |
| PUNTOS por kg y peso por envase de cada material | `material_rates` | PET 12 / 0.025, ALUMINUM 30 / 0.014, CARDBOARD 4 / 0.1 |
| Multiplicador del bono por lluvia | `app_settings.rain_bonus_multiplier` | 1.10 |
| Días de caducidad de cupones/QR | `app_settings.redemption_ttl_days` | 30 (si falta la fila, `REDEMPTION_TTL_DAYS`) |
| Reglas sector → zona | `sector_rules` | las palabras clave históricas de `sector.ts` |

## Reglas

- **Lecturas** (`SettingsService.get*`) por la caché en memoria (60 s, grupo `settings`); **toda escritura la invalida** y deja una fila en `admin_audit_log` en la misma transacción.
- **Límites** (`schemas/settings.schemas.ts`): PUNTOS/kg 0–1000, peso 0.001–5 kg, multiplicador 1.00–3.00, caducidad 1–365 días.
- Un cambio solo afecta a lo que ocurra **después**: `point_transactions` y las entregas pasadas no se recalculan.
- **Zonas:** `matchZone()` normaliza (minúsculas, sin acentos ni signos) y busca la palabra clave **al inicio de una palabra** del sector; gana la primera regla habilitada por `position`. Sin coincidencia → CENTRO. Son palabras clave, no regex (sin riesgo de ReDoS).
- Sin fila en BD se usan los valores por defecto del código (`DEFAULT_RATES`, 1.10).

## Archivos

`services/settings.service.ts`, `schemas/settings.schemas.ts`, `utils/sector-zone.ts`, `settings.module.ts`. Tipos de tarifa: `recycling/utils/delivery-rules.ts`.
