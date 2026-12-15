import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ApiErrorEnvelope, ApiOkEnvelope, ApiUnauthorized } from '../../core/docs/openapi.helpers.js';

export const AdminDocs = {
  me: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Comprobar acceso de administrador',
      description:
        'Devuelve la identidad del administrador autenticado. El panel lo llama tras el login para confirmar que la cuenta tiene el rol. ' +
        'Los administradores se definen en `ADMIN_EMAILS` (todos con `ADMIN_PASSWORD`) y se sincronizan al arrancar el servidor. ' +
        'El rol se lee de la base en cada petición: si se quita el correo de la lista, el acceso se pierde en el siguiente arranque aunque el token siga vigente.',
    }),
    ApiOkEnvelope(200, 'La cuenta es administradora.', { id: 7, name: 'admin', email: 'admin@app.com', is_admin: true }),
    ApiUnauthorized('/api/v1/admin/me'),
    ApiErrorEnvelope(403, 'La cuenta es válida pero no es administradora.', 'Administrator access required', '/api/v1/admin/me'),
  ),
};
