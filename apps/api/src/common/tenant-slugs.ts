import { isIP } from 'node:net';
import { ForbiddenException } from '@nestjs/common';
import type { AppRequest } from './types/request.types';

export function requestedSlugs({ headers }: Pick<AppRequest, 'headers'>) {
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
