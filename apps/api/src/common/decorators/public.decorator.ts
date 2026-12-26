import { applyDecorators, SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const PUBLIC_TENANT_KEY = 'publicTenant';

/**
 * @Public() — Mark a route as publicly accessible (skip JwtAuthGuard).
 * Applied to /health, /auth/*, and public tenant endpoints.
 *
 * Usage:
 *   @Public()
 *   @Get('health')
 *   health() { ... }
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const PublicTenant = () => applyDecorators(Public(), SetMetadata(PUBLIC_TENANT_KEY, true));
