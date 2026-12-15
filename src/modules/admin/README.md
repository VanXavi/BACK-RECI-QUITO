# Módulo `admin`

Roles y API del panel de administración: quién es administrador, cómo se crea, cómo se protegen las rutas y los endpoints de configuración, catálogo y consulta.

## Quién es administrador

- Columna `users.is_admin` (`boolean`, **`null` por defecto**; solo toma `true` o `null`).
- Se define en el `.env`: `ADMIN_EMAILS` (correos separados por comas) y `ADMIN_PASSWORD` (≥ 12 caracteres, **la misma para todos**).
- No existe ninguna ruta que permita fijar el rol: el registro y el perfil ignoran `is_admin`.

## Sincronización al arrancar (`AdminProvisioningService`)

Idempotente, en una transacción:

1. Correo de la lista que no existe → se crea (`name` = parte local del correo) con `is_admin = true`.
2. Correo de la lista que ya existe (p. ej. alguien se registró antes) → se promueve conservando sus datos y PUNTOS.
3. Si la contraseña de la cuenta no coincide con `ADMIN_PASSWORD`, se restablece. Si coincide no se toca nada: un reinicio no cambia hashes ni cierra sesiones.
4. Quien tenía `is_admin` y ya no está en la lista pierde el rol (`null`), se le revocan las sesiones y **la cuenta sigue como usuario normal**. Con la lista vacía se degrada a todos.

El log solo lleva recuentos (`created`, `promoted`, `passwordsReset`, `demoted`); nunca correos ni contraseñas.

## Proteger una ruta

```ts
@ApiTags('Administración')
@UseGuards(AdminGuard)   // en la clase: ninguna ruta de /admin queda sin proteger
@Controller('admin')
```

`AdminGuard` corre después del guard global de autenticación y lee `isAdmin` del usuario cargado de la base en cada petición, así que quitar el rol surte efecto sin esperar a que caduque el token. Devuelve 403 si no es administrador (401 si no hay sesión).

## Endpoints

| Ruta | Descripción |
| --- | --- |
| `GET /admin/me` | Identidad del admin autenticado: `{ id, name, email, is_admin: true }`. El panel lo usa para comprobar el acceso. |
| `GET/PUT /admin/settings/points` | Tarifas por material (lista `rates`), multiplicador de lluvia y caducidad. Ver `modules/settings`. |
| `GET/POST /admin/sector-rules`, `PATCH/DELETE /admin/sector-rules/:id`, `POST /admin/sector-rules/preview` | Reglas sector → zona y prueba de un sector. |
| `GET/POST /admin/stations`, `PATCH /admin/stations/:id` | Estaciones (sin DELETE; se pasan a `MAINTENANCE`). El `code` es inmutable. |
| `GET/POST /admin/rewards`, `PATCH /admin/rewards/:id` | Catálogo completo, también las desactivadas. |
| `GET /admin/metrics`, `/users`, `/users/:id`, `/redemptions` | Solo lectura; nunca devuelven contraseñas ni tokens. |
| `GET /admin/audit-log` | Cambios hechos desde el panel (quién, cuándo, antes/después). |

Todas son de administrador (`AdminGuard` en la clase), con límite propio de 300/min. Las mutaciones se auditan (`core/database/audit.ts`) en la misma transacción e invalidan las cachés de estaciones, catálogo y configuración.
El panel React que las usa vive en [`admin/`](../../../admin/README.md) y se sirve en `/admin` (`core/http/admin-ui.ts`).

`is_admin` también aparece en `user` de login/registro y en `GET /user/profile` (`false` para usuarios normales).

## Seguridad

Una contraseña común a todos los administradores es práctica pero débil: no la reutilices, no la subas al repositorio y cámbiala en producción. Cada arranque restablece las cuentas listadas a esa contraseña.

## Archivos

`services/admin-provisioning.service.ts`, `services/admin-catalog.service.ts`, `services/admin-query.service.ts`, `guards/admin.guard.ts`, `controllers/admin*.controller.ts`, `schemas/admin.schemas.ts`, `admin.docs.ts`, `admin.module.ts`.
