import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { UserRow } from '../../auth/repositories/users.repository.js';
import { AdminDocs } from '../admin.docs.js';
import { AdminGuard } from '../guards/admin.guard.js';

/** Todo lo que cuelgue de `/admin` exige administrador: el guard va en la clase para no olvidarlo en una ruta. */
@ApiTags('Administración')
@UseGuards(AdminGuard)
@Throttle({ default: { limit: 300, ttl: 60_000 } })
@Controller('admin')
export class AdminController {
  @Get('me')
  @AdminDocs.me()
  me(@CurrentUser() user: UserRow) {
    return { id: user.id, name: user.name, email: user.email, isAdmin: true };
  }
}
