import { type DynamicModule, Module } from '@nestjs/common';
import type { ApiEnv } from '@toothwallet/config';
import type { OAuth2Client } from 'google-auth-library';

import { AuthModule } from './auth/auth.module.js';
import { AttachmentsModule } from './attachments/attachments.module.js';
import { ClinicsModule } from './clinics/clinics.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { ExpensesModule } from './expenses/expenses.module.js';
import { ExportsModule } from './exports/exports.module.js';
import { FamiliesModule } from './families/families.module.js';
import { HealthController } from './health/health.controller.js';
import { loggerModule } from './logger.js';
import { ServicesModule } from './services.module.js';
import { VisitsModule } from './visits/visits.module.js';

@Module({})
export class AppModule {
  static register(env: ApiEnv, google: OAuth2Client): DynamicModule {
    return {
      module: AppModule,
      imports: [
        loggerModule(env.LOG_LEVEL),
        ServicesModule.register(env),
        AuthModule.register(env, google),
        FamiliesModule,
        ClinicsModule,
        VisitsModule,
        ExpensesModule,
        AttachmentsModule,
        DashboardModule,
        ExportsModule,
      ],
      controllers: [HealthController],
    };
  }
}
