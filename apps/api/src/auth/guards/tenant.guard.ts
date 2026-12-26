import { isIP } from 'node:net';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@repo/shared';
import { IS_PUBLIC_KEY, PUBLIC_TENANT_KEY } from '../../common/decorators/public.decorator';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import type { AppRequest } from '../../common/types/request.types';
import { PrismaService } from '../../prisma/prisma.service';

const tenantFields = {
  id: true,
  slug: true,
  name: true,
  status: true,
  plan: true,
  themeConfig: true,
} as const;

function requestedSlugs({ headers }: AppRequest) {
  const header = headers['x-tenant-slug'];
  if (Array.isArray(header)) throw new ForbiddenException('Ambiguous tenant');
  const explicit = header?.trim().toLowerCase();
  const hostname = String(headers.host ?? '')
    .split(':')[0]
    .toLowerCase()
    .replace(/\.$/, '');
  const parts = hostname.split('.');
  const subdomain =
    !isIP(hostname) && parts.length >= 3 && !['www', 'api'].includes(parts[0])
      ? parts[0]
      : undefined;
  return { explicit, subdomain };
}

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const targets = [context.getHandler(), context.getClass()];
    const req = context.switchToHttp().getRequest<AppRequest>();
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) {
      if (!this.reflector.getAllAndOverride<boolean>(PUBLIC_TENANT_KEY, targets)) return true;
      const { explicit, subdomain } = requestedSlugs(req);
      const slug = explicit || subdomain;
      if (!slug) throw new NotFoundException('Tenant required');
      const tenant = await this.prisma.tenant.findUnique({ where: { slug }, select: tenantFields });
      if (!tenant) throw new NotFoundException('Unknown tenant');
      if (tenant.status === 'SUSPENDED') throw new ForbiddenException('Tenant suspended');
      req.tenant = { ...tenant, themeConfig: tenant.themeConfig as Record<string, unknown> };
      return true;
    }

    const user = req.user;
    if (!user) throw new ForbiddenException();
    // Check live membership so a previously issued token cannot outlive a reassignment.
    const account = await this.prisma.user.findUnique({
      where: { id: user.userId },
      select: { isActive: true, role: true, tenantId: true, tenant: { select: tenantFields } },
    });
    if (!account?.isActive || account.role !== user.role || account.tenantId !== user.tenantId) {
      throw new ForbiddenException('Invalid account scope');
    }
    if (user.role === Role.SUPER_ADMIN) {
      const roles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, targets);
      if (account.tenantId !== null || !roles?.includes(Role.SUPER_ADMIN)) {
        throw new ForbiddenException('Platform access denied');
      }
      return true;
    }

    const tenant = account.tenant;
    const { explicit, subdomain } = requestedSlugs(req);
    if (
      !tenant ||
      tenant.status === 'SUSPENDED' ||
      (explicit && explicit !== tenant.slug) ||
      (subdomain && subdomain !== tenant.slug)
    ) {
      throw new ForbiddenException('Invalid tenant scope');
    }
    req.tenant = { ...tenant, themeConfig: tenant.themeConfig as Record<string, unknown> };
    return true;
  }
}
