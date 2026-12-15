import { CanActivate, ExecutionContext, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import type { UserRow } from '../../auth/repositories/users.repository.js';

/**
 * Exige `is_admin = true`. Se aplica con `@UseGuards(AdminGuard)` en el controlador, así que corre después del guard
 * global de autenticación. El usuario viene de BD en cada petición (`JwtAuthProvider.validate`): quitar el rol surte
 * efecto de inmediato, sin esperar a que caduque el access token.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  private readonly logger = new Logger(AdminGuard.name);

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ user?: UserRow }>();
    if (request.user?.isAdmin === true) return true;
    this.logger.warn(`Admin access denied user=${request.user?.id ?? 'unknown'}`);
    throw new ForbiddenException('Administrator access required');
  }
}
