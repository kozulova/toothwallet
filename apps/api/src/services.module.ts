import {
  type DynamicModule,
  type FactoryProvider,
  Inject,
  Module,
  type OnApplicationShutdown,
  type OnModuleInit,
  type Type,
} from '@nestjs/common';
import {
  AttachmentService,
  ClinicService,
  createServices,
  DashboardService,
  ExpenseService,
  ExportService,
  FileService,
  FamilyMemberService,
  FamilyService,
  HealthService,
  type Services,
  SessionService,
  ToothService,
  UserService,
  VisitService,
} from '@toothwallet/application';
import type { ApiEnv } from '@toothwallet/config';
import { Database, OldRecordsError } from '@toothwallet/database';
import { Logger } from 'nestjs-pino';

import { LocalFileStorage } from './storage/local-file-storage.js';

const SERVICES = Symbol('SERVICES');

/** Makes one application service injectable, with its class as the token. */
function provide<Name extends keyof Services>(
  token: Type<Services[Name]>,
  name: Name,
): FactoryProvider<Services[Name]> {
  return { provide: token, inject: [SERVICES], useFactory: (services: Services) => services[name] };
}

const serviceProviders = [
  provide(HealthService, 'health'),
  provide(ClinicService, 'clinics'),
  provide(VisitService, 'visits'),
  provide(ToothService, 'teeth'),
  provide(ExpenseService, 'expenses'),
  provide(FamilyMemberService, 'familyMembers'),
  provide(AttachmentService, 'attachments'),
  provide(DashboardService, 'dashboard'),
  provide(ExportService, 'exports'),
];

/**
 * Connects NestJS to the application services. They are plain classes, so controllers name the
 * class they need: `@Inject(VisitService)`.
 */
@Module({})
export class ServicesModule implements OnModuleInit, OnApplicationShutdown {
  constructor(@Inject(Database) private readonly database: Database) {}

  static register(env: ApiEnv): DynamicModule {
    return {
      module: ServicesModule,
      global: true,
      providers: [
        {
          provide: Database,
          inject: [Logger],
          useFactory: (logger: Logger) =>
            new Database({
              uri: env.MONGODB_URI,
              onConnected: () => logger.log('Connected to MongoDB'),
              onConnectionError: (error) =>
                logger.warn(
                  error instanceof OldRecordsError
                    ? error.message
                    : 'MongoDB is not reachable. Start it with "pnpm db:up". Retrying.',
                ),
            }),
        },
        {
          provide: SERVICES,
          inject: [Database],
          useFactory: (database: Database) => createServices({ database }),
        },
        {
          provide: FileService,
          inject: [Database],
          useFactory: (database: Database) =>
            new FileService(database.repositories, new LocalFileStorage(env.ATTACHMENTS_DIR)),
        },
        {
          provide: FamilyService,
          inject: [Database],
          useFactory: (database: Database) =>
            new FamilyService(
              database.repositories,
              database,
              env.LOCAL_OWNER_EMAIL === undefined
                ? undefined
                : { email: env.LOCAL_OWNER_EMAIL, familyId: env.LOCAL_OWNER_ID },
            ),
        },
        {
          provide: UserService,
          inject: [Database, FamilyService],
          useFactory: (database: Database, families: FamilyService) =>
            new UserService(database.repositories, families, database),
        },
        {
          provide: SessionService,
          inject: [Database],
          useFactory: (database: Database) =>
            new SessionService(database.repositories, { now: () => new Date() }),
        },
        ...serviceProviders,
      ],
      exports: [...serviceProviders, FileService, UserService, SessionService, FamilyService],
    };
  }

  onModuleInit(): void {
    this.database.connect();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.database.close();
  }
}
