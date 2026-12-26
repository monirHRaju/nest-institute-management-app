import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { TenantGuard } from './auth/guards/tenant.guard';
import { TenantsModule } from './tenants/tenants.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';

import { PublicModule } from './public/public.module';
import { CategoriesModule } from './categories/categories.module';
import { CoursesModule } from './courses/courses.module';
import { BatchesModule } from './batches/batches.module';
import { AdmissionsModule } from './admissions/admissions.module';
import { StudentsModule } from './students/students.module';
import { AttendanceModule } from './attendance/attendance.module';
import { FeesModule } from './fees/fees.module';
import { StaffModule } from './staff/staff.module';
import { PayrollModule } from './payroll/payroll.module';
import { ExamsModule } from './exams/exams.module';
import { SmsModule } from './sms/sms.module';
import { ReportsModule } from './reports/reports.module';

@Module({
  imports: [
    // ── Global env config ──────────────────────────────────────────────────
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),

    // ── Rate limiting ──────────────────────────────────────────────────────
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),

    // ── Database (global) ─────────────────────────────────────────────────
    PrismaModule,

    // ── Feature modules ───────────────────────────────────────────────────
    AuthModule,
    TenantsModule,
    PublicModule,
    CategoriesModule,
    CoursesModule,
    BatchesModule,
    AdmissionsModule,
    StudentsModule,
    AttendanceModule,
    FeesModule,
    StaffModule,
    PayrollModule,
    ExamsModule,
    SmsModule,
    ReportsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // ── Global guards (order matters: JWT first, then Roles) ───────────────
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,  // validates Bearer token on all non-@Public() routes
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,    // checks @Roles() metadata, runs after JWT validation
    },
    { provide: APP_GUARD, useClass: TenantGuard },
  ],
})
export class AppModule {}
