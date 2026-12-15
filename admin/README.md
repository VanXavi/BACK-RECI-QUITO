# Panel de administración (`admin/`)

SPA de React para operar RECI-QUITO sin tocar código: parámetros de PUNTOS, zonas y sectores, estaciones, recompensas y consulta de usuarios y canjes. Es un paquete **independiente** del backend (su propio `package.json`, lint y tests) que el backend sirve como estático en **`/admin`**.

## Stack

React 19 · Vite · TypeScript · React Router · TanStack Query · axios · zustand · react-hook-form + zod · Tailwind CSS 4 · shadcn/ui (Radix) · sonner · Vitest + Testing Library + MSW.

## Desarrollo

```bash
bun run start:dev            # API en :3000 (raíz del repo)
bun run admin:install        # una vez
bun run admin:dev            # panel en http://localhost:5173/admin/ (proxy /api → :3000)
```

Define `ADMIN_EMAILS` y `ADMIN_PASSWORD` en el `.env` del backend: el panel solo deja entrar a esas cuentas. `VITE_API_TARGET` cambia el destino del proxy.

```bash
bun run admin:test           # 57 pruebas (Vitest + MSW)
bun run admin:build          # admin/dist, lo que sirve el backend
```

## Producción

El `Dockerfile` construye el panel en una etapa propia y copia `admin/dist` a la imagen; Fastify lo sirve en `/admin` (`src/core/http/admin-ui.ts`). Mismo origen que la API: sin CORS. `ADMIN_UI_ENABLED=false` lo apaga; `ADMIN_UI_DIR` cambia la carpeta. Sin build, la API arranca igual y `/admin` responde 404.

## Estructura

```
src/
  lib/api.ts         axios + Bearer + refresh de token en una sola llamada + login/logout/restoreSession
  lib/query.ts       QueryClient y fábrica de claves
  lib/errors.ts      ApiError / NotAdminError (los 422 traen «campo: motivo»)
  lib/forms.ts       pinta los 422 del backend bajo cada campo
  stores/            zustand: sesión (auth) y tema (ui)
  components/        layout, page (carga/error/vacío), diálogos y shadcn (components/ui)
  features/<área>/   una carpeta por pantalla, con su prueba al lado
  types/api.ts       formas de las respuestas (snake_case)
```

## Reglas

- **Sesión:** el access token vive solo en memoria; el refresh token en `sessionStorage` (se borra al cerrar la pestaña). Varias 401 simultáneas comparten un único refresh. Una cuenta sin `is_admin` se rechaza en el login y su sesión se revoca.
- **Datos del servidor** solo en TanStack Query; zustand es para sesión y UI. Tras cada mutación se invalida la clave afectada (`lib/query.ts`).
- Los límites de los formularios replican los del backend (`settings.schemas.ts`, `admin.schemas.ts`); el servidor siempre tiene la última palabra y sus 422 se muestran bajo el campo.
- Terminología: **PUNTOS**. UI en español.
- Las listas de objetos con clave de enum (`PET`) se envían como arrays: el envelope pasa las claves a minúsculas.
