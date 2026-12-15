# Módulo `docs`

`setup-docs.ts` monta OpenAPI (`/docs/openapi.json`) y Scalar (`/docs`) desde `main.ts`, fuera del prefijo `/api/v1` y del guard Bearer.

- `DOCS_PUBLIC=true`: acceso libre.
- Si no: HTTP Basic con `DOCS_USER` / `DOCS_PASSWORD` (comparación en tiempo constante).
- La CSP de helmet se relaja solo en `/docs` para que cargue Scalar.

## Cómo documentar un endpoint

1. En el módulo, un `<modulo>.docs.ts` con decoradores compuestos (`applyDecorators`), usado en el controlador como `@AuthDocs.login()`.
2. `ApiOperation` con `summary` corto y `description` que explique reglas, límites y efectos.
3. `ApiZodBody(schema, ejemplo)`: el esquema del cuerpo se **genera del mismo Zod que valida**, así docs y validación no divergen.
4. `ApiOkEnvelope(status, texto, ejemploData)` y `ApiErrorEnvelope(...)` / `ApiValidationError` / `ApiUnauthorized` para respuestas con ejemplo en el formato `{ success, data }` / error uniforme.
5. `@ApiBearerAuth('bearer')` solo en rutas protegidas; `@ApiTags(...)` en el controlador (y registrar el tag en `setup-docs.ts`).

Helpers en `openapi.helpers.ts`. El nombre de la app viene de `APP_NAME`; la descripción general (flujo de tokens, convenciones, códigos) está en `setup-docs.ts`.
