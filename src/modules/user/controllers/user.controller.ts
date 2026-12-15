import { Body, Controller, Get, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { updateProfileSchema, type UpdateProfileInput } from '../schemas/user.schemas.js';
import type { UserRow } from '../../auth/repositories/users.repository.js';
import { ApiTags } from '@nestjs/swagger';
import { UserDocs } from '../user.docs.js';
import { UserService } from '../services/user.service.js';

@ApiTags('Perfil')
@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('profile')
  @UserDocs.getProfile()
  getProfile(@CurrentUser() user: UserRow) {
    return this.userService.getProfile(user);
  }

  @Put('profile')
  @UserDocs.updateProfile()
  updateProfile(
    @CurrentUser() user: UserRow,
    @Body({ schema: updateProfileSchema }) body: UpdateProfileInput,
  ) {
    return this.userService.updateProfile(user, body);
  }
}
