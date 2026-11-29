import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import {
  appConfig,
  databaseConfig,
  fileLimitsConfig,
  firebaseConfig,
  jwtConfig,
  mailConfig,
  queueConfig,
  storageConfig,
  throttleConfig,
} from './config/app.config';
import { envValidationSchema } from './config/env.validation';
import { AdminModule } from './admin/admin.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { JwtAuthGuard, RolesGuard } from './common/guards/auth.guards';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { FilesModule } from './files/files.module';
import { FirebaseModule } from './firebase/firebase.module';
import { FoldersModule } from './folders/folders.module';
import { HealthController } from './health.controller';
import { JobsModule } from './jobs/jobs.module';
import { PrismaModule } from './prisma/prisma.module';
import { SharingModule } from './sharing/sharing.module';
import { StorageModule } from './storage/storage.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
      load: [
        appConfig,
        databaseConfig,
        jwtConfig,
        storageConfig,
        mailConfig,
        throttleConfig,
        fileLimitsConfig,
        queueConfig,
        firebaseConfig,
      ],
      validationSchema: envValidationSchema,
      validationOptions: {
        allowUnknown: true,
        abortEarly: false,
      },
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: (Number(config.get('THROTTLE_TTL_SECONDS')) || 60) * 1000,
          limit: Number(config.get('THROTTLE_LIMIT')) || 120,
        },
      ],
    }),
    PrismaModule,
    FirebaseModule,
    AuditModule,
    StorageModule,
    JobsModule,
    AuthModule,
    UsersModule,
    FoldersModule,
    FilesModule,
    SharingModule,
    AnalyticsModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
  ],
})
export class AppModule {}
