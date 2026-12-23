import { notFound, validationError } from '@toothwallet/domain';
import type {
  CreateVisitInput,
  DentistListDto,
  ListDentistsQuery,
  ListVisitsQuery,
  PageOf,
  UpdateVisitInput,
  VisitDetailDto,
  VisitDto,
} from '@toothwallet/shared';

import type { RequestContext } from '../context.js';
import type { Clock, UnitOfWork } from '../ports.js';
import type { Repositories } from '../repositories.js';
import type { RecordViews } from '../support/record-views.js';
import { rejectFutureDate, requireReference } from '../support/rules.js';

const DENTIST_SUGGESTIONS = 20;

export class VisitService {
  constructor(
    private readonly repositories: Repositories,
    private readonly views: RecordViews,
    private readonly unitOfWork: UnitOfWork,
    private readonly clock: Clock,
  ) {}

  async list(
    { ownerId }: RequestContext,
    { page, pageSize, sort, ...filter }: ListVisitsQuery,
  ): Promise<PageOf<VisitDto>> {
    const { items, totalItems } = await this.repositories.visits.list(
      ownerId,
      filter,
      { page, pageSize },
      sort,
    );
    return { items: await this.views.visits(ownerId, items), page, pageSize, totalItems };
  }

  async get({ ownerId }: RequestContext, id: string): Promise<VisitDetailDto> {
    const visit = await this.repositories.visits.findById(ownerId, id);
    if (!visit) throw notFound('visit');
    return this.views.visitDetail(ownerId, visit);
  }

  async create(context: RequestContext, input: CreateVisitInput): Promise<VisitDetailDto> {
    const { ownerId, source } = context;
    await this.check(context, input);
    const visit = await this.repositories.visits.create(ownerId, { ...input, source });
    return this.views.visitDetail(ownerId, visit);
  }

  async update(
    context: RequestContext,
    id: string,
    changes: UpdateVisitInput,
  ): Promise<VisitDetailDto> {
    const { ownerId } = context;
    const current = await this.repositories.visits.findById(ownerId, id);
    if (!current) throw notFound('visit');

    await this.check(context, changes);
    checkTreatmentIds(
      changes,
      current.treatments.map((treatment) => treatment.id),
    );
    const visit = await this.repositories.visits.update(ownerId, id, changes);
    if (!visit) throw notFound('visit');
    return this.views.visitDetail(ownerId, visit);
  }

  /** Keeps the visit's expenses and files. The expenses get the visit's clinic. */
  async delete({ ownerId }: RequestContext, id: string): Promise<void> {
    const { visits, expenses, attachments } = this.repositories;

    await this.unitOfWork.run(async () => {
      const visit = await visits.findById(ownerId, id);
      if (!visit) throw notFound('visit');

      await expenses.detachFromVisit(ownerId, id, visit.clinicId);
      await attachments.detachFromVisit(ownerId, id);
      await visits.delete(ownerId, id);
    });
  }

  async suggestDentists(
    { ownerId }: RequestContext,
    { search }: ListDentistsQuery,
  ): Promise<DentistListDto> {
    return {
      items: await this.repositories.visits.dentists(ownerId, search, DENTIST_SUGGESTIONS),
    };
  }

  /** The rules that need the current date or other records. Drafts use them before saving. */
  async check({ ownerId }: RequestContext, input: UpdateVisitInput): Promise<void> {
    rejectFutureDate('visitDate', input.visitDate, this.clock);
    await requireReference('clinicId', input.clinicId, this.repositories.clinics, ownerId);
  }
}

/** A treatment ID must belong to this visit and appear once. */
function checkTreatmentIds({ treatments = [] }: UpdateVisitInput, known: string[]): void {
  const available = new Set(known);
  const errors = treatments.flatMap(({ id }, index) =>
    id === undefined || available.delete(id.toLowerCase())
      ? []
      : [
          {
            path: `treatments.${index}.id`,
            code: 'INVALID_VALUE' as const,
            message: 'Not a treatment of this visit, or used twice.',
          },
        ],
  );
  if (errors.length > 0) throw validationError(...errors);
}
