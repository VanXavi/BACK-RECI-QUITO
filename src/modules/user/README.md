# Módulo `user`

Perfil del ciudadano autenticado.

## Endpoints (`/api/v1/user`, Bearer)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/profile` | Perfil, `points_balance`, `total_kg_recovered`, `total_containers_diverted`, `level`, `active_coupons_count` y lista `active_coupons` (canjes `ACTIVE`). |
| PUT | `/profile` | Actualiza `name`, `sector` y/o contraseña (`current_password` + `new_password` + `new_password_confirmation`). Cambiar contraseña cierra todas las sesiones. |

## Archivos

- `controllers/user.controller.ts`, `services/user.service.ts` — rutas y lógica.
- `schemas/user.schemas.ts` — validación del PUT.
- `utils/level.ts` — `computeLevel(kg)`: Semilla (0), Brote (10), Árbol (50), Bosque (150). Único lugar con los umbrales; el PRD no los define, ajustarlos aquí.
- `user.module.ts` — importa `AuthModule` para reutilizar `UsersRepository`.

## Pruebas

Unitarias junto al código; `test/integration/user.service.int-spec.ts` (SQL real) y `test/e2e/auth.e2e-spec.ts`.
