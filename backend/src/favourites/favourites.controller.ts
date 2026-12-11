import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AUTH_COOKIE } from '../auth/auth.constants';
import { RolesGuard } from '../common/roles.guard';
import { Roles } from '../common/roles.decorator';
import { Role } from '../common/role.enum';
import { CurrentUser } from '../common/current-user.decorator';
import type { AuthUser } from '../common/auth-user.interface';
import { FavouritesService } from './favourites.service';
import { CreateFavouriteDto } from './dto/favourite.dto';
import { FavouriteType } from './schemas/favourite.schema';

// Bonus: favourites. Only travelers (USER) have favourites.
@ApiTags('Favourites (bonus)')
@ApiCookieAuth(AUTH_COOKIE)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.USER)
@Controller('favourites')
export class FavouritesController {
  constructor(private readonly favourites: FavouritesService) {}

  @Get()
  @ApiOperation({ summary: 'My favourites (optionally one type), newest first' })
  @ApiQuery({ name: 'type', required: false, enum: FavouriteType })
  list(@CurrentUser() user: AuthUser, @Query('type') type?: string) {
    return this.favourites.list(user.userId, type);
  }

  @Get(':targetType/:targetId')
  @ApiOperation({ summary: 'Is this item in my favourites?' })
  status(@CurrentUser() user: AuthUser, @Param('targetType') targetType: FavouriteType, @Param('targetId') targetId: string) {
    return this.favourites.status(user.userId, targetType, targetId);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Save a flight, hotel, public itinerary or published post' })
  add(@CurrentUser() user: AuthUser, @Body() dto: CreateFavouriteDto) {
    return this.favourites.add(user.userId, dto.targetType, dto.targetId);
  }

  @Delete(':targetType/:targetId')
  @ApiOperation({ summary: 'Remove an item from my favourites' })
  remove(@CurrentUser() user: AuthUser, @Param('targetType') targetType: FavouriteType, @Param('targetId') targetId: string) {
    return this.favourites.remove(user.userId, targetType, targetId);
  }
}
