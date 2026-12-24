import { AttachmentService } from './attachments/attachment-service.js';
import { ClinicService } from './clinics/clinic-service.js';
import { DashboardService } from './dashboard/dashboard-service.js';
import { DraftService } from './drafts/draft-service.js';
import { ExpenseService } from './expenses/expense-service.js';
import { ExportService } from './exports/export-service.js';
import { FamilyMemberService } from './families/family-member-service.js';
import { HealthService } from './health/health-service.js';
import type { Clock, DatabaseProbe, UnitOfWork } from './ports.js';
import type { Repositories } from './repositories.js';
import { RecordViews } from './support/record-views.js';
import { ToothService } from './teeth/tooth-service.js';
import { VisitService } from './visits/visit-service.js';

export interface ServiceDependencies {
  database: DatabaseProbe & UnitOfWork & { repositories: Repositories };
  /** The real time, unless a test needs another one. */
  clock?: Clock;
}

const systemClock: Clock = { now: () => new Date() };

/**
 * Builds every application service. The REST API and the MCP server both call this, which is what
 * keeps their behavior identical.
 */
export function createServices({ database, clock = systemClock }: ServiceDependencies) {
  const { repositories } = database;
  const views = new RecordViews(repositories);

  const clinics = new ClinicService(repositories, views);
  const visits = new VisitService(repositories, views, database, clock);
  const expenses = new ExpenseService(repositories, views, database, clock);

  return {
    health: new HealthService(database),
    clinics,
    visits,
    teeth: new ToothService(repositories, views),
    expenses,
    familyMembers: new FamilyMemberService(repositories, clock),
    attachments: new AttachmentService(repositories, views),
    dashboard: new DashboardService(repositories, views, clock),
    exports: new ExportService(repositories, views, clock),
    drafts: new DraftService(repositories, { clinics, visits, expenses }, database, clock),
  };
}

export type Services = ReturnType<typeof createServices>;
