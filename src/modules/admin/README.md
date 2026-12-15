# Módulo `admin`

Base de roles para el panel de administración. Hoy: quién es administrador, cómo se crea y cómo se protegen las rutas. El panel React y los endpoints de zonas/pesos vendrán después.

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

`is_admin` también aparece en `user` de login/registro y en `GET /user/profile` (`false` para usuarios normales).

## Seguridad

Una contraseña común a todos los administradores es práctica pero débil: no la reutilices, no la subas al repositorio y cámbiala en producción. Cada arranque restablece las cuentas listadas a esa contraseña.

## Archivos

`services/admin-provisioning.service.ts`, `guards/admin.guard.ts`, `controllers/admin.controller.ts`, `admin.docs.ts`, `admin.module.ts`.
