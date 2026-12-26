import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBatchDto, UpdateBatchDto, Role } from '@repo/shared';
import { withTenant } from '@repo/db';

@Injectable()
export class BatchesService {
  constructor(private prisma: PrismaService) {}

  private async validateLinks(tenantId: string, dto: UpdateBatchDto) {
    if (dto.courseId !== undefined) {
      const course = await this.prisma.course.findFirst({
        where: { id: dto.courseId, tenantId }, select: { id: true },
      });
      if (!course) throw new NotFoundException('Course not found');
    }
    if (dto.instructorId !== undefined) {
      const instructor = await this.prisma.user.findFirst({
        where: { id: dto.instructorId, tenantId, role: Role.INSTRUCTOR }, select: { id: true },
      });
      if (!instructor) throw new NotFoundException('Instructor not found');
    }
  }

  async create(tenantId: string, createBatchDto: CreateBatchDto) {
    await this.validateLinks(tenantId, createBatchDto);
    return this.prisma.batch.create({
      data: withTenant(tenantId, createBatchDto),
    });
  }

  async findAll(tenantId: string, user: any) {
    const whereClause = {
      tenantId,
      course: { tenantId },
      OR: [{ instructorId: null }, { instructor: { tenantId } }],
      instructorId: user.role === Role.INSTRUCTOR ? user.userId ?? user.id : undefined,
    };
    return this.prisma.batch.findMany({
      where: whereClause,
      include: {
        course: true,
        instructor: { select: { id: true, firstName: true, lastName: true, email: true } },
        _count: { select: { students: { where: { tenantId } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(tenantId: string, id: string, user: any) {
    const batch = await this.prisma.batch.findFirst({
      where: { id, tenantId, course: { tenantId }, OR: [{ instructorId: null }, { instructor: { tenantId } }] },
      include: {
        course: true,
        instructor: { select: { id: true, firstName: true, lastName: true, email: true } },
        _count: { select: { students: { where: { tenantId } } } },
      },
    });
    if (!batch) throw new NotFoundException('Batch not found');
    
    // Instructor restriction
    const instructorUserId = user?.userId ?? user?.id;
    if (user.role === Role.INSTRUCTOR && batch.instructorId !== instructorUserId) {
      throw new ForbiddenException('You do not have access to this batch');
    }
    return batch;
  }

  async update(tenantId: string, id: string, updateBatchDto: UpdateBatchDto, user: any) {
    await this.findOne(tenantId, id, user);
    await this.validateLinks(tenantId, updateBatchDto);
    return this.prisma.batch.update({
      where: { id, tenantId },
      data: updateBatchDto,
    });
  }

  async remove(tenantId: string, id: string, user: any) {
    await this.findOne(tenantId, id, user);
    return this.prisma.batch.delete({
      where: { id, tenantId },
    });
  }
}
