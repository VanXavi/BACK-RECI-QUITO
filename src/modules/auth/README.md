# Módulo `auth`

Registro, login, renovación y cierre de sesión. Usa `@nestjs/authentication` (guard global) con JWT Bearer de corta duración y refresh token persistido.

## Endpoints (`/api/v1/auth`)

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| POST | `/register` | público (10/min) | Crea cuenta (`password_confirmation` obligatorio) y devuelve tokens + usuario. 409 si el email existe. |
| POST | `/login` | público (10/min) | Valida credenciales; 401 genérico si fallan (sin enumerar emails). |
| POST | `/refresh` | público (20/min) | Cambia un `refresh_token` (un solo uso) por un par nuevo. Reutilizarlo revoca toda su familia. |
| POST | `/logout` | Bearer | 204. Con `refresh_token` revoca esa sesión; sin él, todas las del usuario. |

Respuesta de sesión: `access_token`, `token_type: "Bearer"`, `refresh_token`, `expires_in`, `user { id, name, email, sector, points_balance }`.

## Archivos

Carpetas por rol: `controllers/`, `services/`, `repositories/`, `providers/`, `stores/`, `schemas/`.

- `auth.controller.ts` / `auth.service.ts` — rutas y lógica (hash con `PasswordHasher`, emisión con `TokenService`).
- `auth.schemas.ts` — esquemas Zod de entrada (register, login, refresh, logout, update de perfil).
- `jwt-auth.provider.ts` — valida el JWT y carga el usuario por `sub`.
- `drizzle-refresh-token.store.ts` — almacén de refresh tokens en Postgres (`refresh_tokens`, `revoked_refresh_families`); el uso único es un `UPDATE ... WHERE used_at IS NULL` atómico.
- `users.repository.ts` — acceso a la tabla `users` (lo reutilizan otros módulos).
- `auth.module.ts` — configura `AuthenticationModule` (access 15 min; refresh 30 d, tope 90 d).

## Reglas

- El access token ya emitido sigue válido hasta expirar aunque se haga logout.
- Nunca devolver el campo `password`.

## Pruebas

Unitarias junto al código; integración en `test/integration/` (`users.repository`, `refresh-token.store`); flujos HTTP completos en `test/e2e/auth.e2e-spec.ts`.
