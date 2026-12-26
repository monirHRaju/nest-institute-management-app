import { randomUUID } from 'node:crypto';
import type { Prisma } from '@repo/db';
import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import { Role } from '@repo/shared';
import type { JwtPayload, LoginDto } from '@repo/shared';
import { requestedSlugs } from '../common/tenant-slugs';
import type { AppRequest } from '../common/types/request.types';
import { PrismaService } from '../prisma/prisma.service';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ValidatedUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  tenantId: string | null;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: Omit<ValidatedUser, never>;
}

// ── Service ───────────────────────────────────────────────────────────────────

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async validateCredentials(
    { email, password, tenantSlug }: LoginDto,
    request: Pick<AppRequest, 'headers'>,
  ): Promise<ValidatedUser | null> {
    const { explicit, subdomain } = requestedSlugs(request);
    const slug = tenantSlug ?? explicit ?? subdomain;
    if (explicit === '' || (explicit && explicit !== slug) || (subdomain && subdomain !== slug)) {
      return null;
    }
    const tenant = slug
      ? await this.prisma.tenant.findUnique({ where: { slug }, select: { id: true, status: true } })
      : null;
    if (slug && (!tenant || tenant.status === 'SUSPENDED')) return null;

    // PostgreSQL allows duplicate (email, NULL) pairs. Reject ambiguous platform accounts.
    const users = await this.prisma.user.findMany({
      where: tenant
        ? { email, tenantId: tenant.id, role: { not: Role.SUPER_ADMIN } }
        : { email, tenantId: null, role: Role.SUPER_ADMIN },
      take: 2,
      select: {
        id: true,
        email: true,
        passwordHash: true,
        firstName: true,
        lastName: true,
        role: true,
        tenantId: true,
        isActive: true,
      },
    });

    if (users.length !== 1 || !users[0].isActive) return null;
    const [user] = users;

    const passwordValid = await bcrypt.compare(password, user.passwordHash);
    if (!passwordValid) return null;

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role as Role,
      tenantId: user.tenantId,
    };
  }

  // ── 2. Login — issue tokens + store session ──────────────────────────────────
  async login(
    user: ValidatedUser,
    userAgent?: string,
    ipAddress?: string,
  ): Promise<LoginResult> {
    const accessToken = this.generateAccessToken(user);
    const refreshToken = await this.storeRefreshToken(
      user.id,
      user.tenantId,
      userAgent,
      ipAddress,
    );

    return { accessToken, refreshToken, user };
  }

  // ── 3. Refresh — rotate refresh token ───────────────────────────────────────
  // Serialize refresh and logout on the root row, including requests using a spent token.
  private async lockFamily(tx: Prisma.TransactionClient, token: string) {
    const [root] = await tx.$queryRaw<{ id: string }[]>`
      SELECT root.id FROM "sessions" AS root
      JOIN "sessions" AS member ON member."familyId" = root.id
      WHERE member."refreshToken" = ${token} AND root."userId" = member."userId"
      FOR UPDATE OF root
    `;
    return root?.id;
  }

  async refreshToken(token: string): Promise<{ accessToken: string; refreshToken: string }> {
    return this.prisma.$transaction(async (tx) => {
      const familyId = await this.lockFamily(tx, token);
      if (!familyId) throw new UnauthorizedException('Invalid or expired refresh token');
      const session = await tx.session.findUnique({
        where: { refreshToken: token },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              role: true,
              tenantId: true,
              tenant: { select: { status: true } },
              firstName: true,
              lastName: true,
              isActive: true,
            },
          },
        },
      });

      if (!session || session.isRevoked || session.expiresAt <= new Date()) {
        throw new UnauthorizedException('Invalid or expired refresh token');
      }

      const { user } = session;
      if (
        !user.isActive ||
        session.tenantId !== user.tenantId ||
        (user.role === Role.SUPER_ADMIN
          ? user.tenantId !== null
          : !user.tenant || user.tenant.status === 'SUSPENDED')
      ) {
        throw new UnauthorizedException('Invalid or expired refresh token');
      }

      const claimed = await tx.session.updateMany({
        where: { id: session.id, familyId, isRevoked: false, expiresAt: { gt: new Date() } },
        data: { isRevoked: true },
      });
      if (claimed.count !== 1) throw new UnauthorizedException('Invalid or expired refresh token');

      const accessToken = this.generateAccessToken({ ...user, role: user.role as Role });
      const refreshToken = await this.storeRefreshToken(
        user.id, user.tenantId, session.userAgent ?? undefined, session.ipAddress ?? undefined,
        tx, familyId,
      );
      return { accessToken, refreshToken };
    });
  }

  // ── 4. Logout — revoke session ───────────────────────────────────────────────
  async logout(refreshToken: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const familyId = await this.lockFamily(tx, refreshToken);
      if (!familyId) return;
      await tx.session.updateMany({
        where: { familyId, isRevoked: false },
        data: { isRevoked: true },
      });
    });
  }

  // ── 5. Get current user profile ──────────────────────────────────────────────
  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        tenantId: true,
        phone: true,
        isActive: true,
        createdAt: true,
        tenant: {
          select: { id: true, name: true, slug: true, plan: true },
        },
      },
    });

    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────

  private generateAccessToken(user: ValidatedUser): string {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
    };

    return this.jwtService.sign(payload, {
      secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      expiresIn: this.config.get<string>('JWT_ACCESS_EXPIRES_IN', '15m') as any,
    });
  }

  private async storeRefreshToken(
    userId: string,
    tenantId: string | null,
    userAgent?: string,
    ipAddress?: string,
    db: Prisma.TransactionClient = this.prisma,
    familyId?: string,
  ): Promise<string> {
    const id = randomUUID();
    const token = nanoid(64);
    const expiresInDays = 7;
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + expiresInDays);

    await db.session.create({
      data: {
        id,
        familyId: familyId ?? id,
        refreshToken: token,
        userId,
        tenantId,
        expiresAt,
        userAgent: userAgent ?? null,
        ipAddress: ipAddress ?? null,
      },
    });

    return token;
  }
}
