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
import { decideMember, rejectFutureDate, requireReference } from '../support/rules.js';

const DENTIST_SUGGESTIONS = 20;

export class VisitService {
  constructor(
    private readonly repositories: Repositories,
    private readonly views: RecordViews,
    private readonly unitOfWork: UnitOfWork,
    private readonly clock: Clock,
  ) {}

  async list(
    { familyId }: RequestContext,
    { page, pageSize, sort, ...filter }: ListVisitsQuery,
  ): Promise<PageOf<VisitDto>> {
    const { items, totalItems } = await this.repositories.visits.list(
      familyId,
      filter,
      { page, pageSize },
      sort,
    );
    return { items: await this.views.visits(familyId, items), page, pageSize, totalItems };
  }

  async get({ familyId }: RequestContext, id: string): Promise<VisitDetailDto> {
    const visit = await this.repositories.visits.findById(familyId, id);
    if (!visit) throw notFound('visit');
    return this.views.visitDetail(familyId, visit);
  }

  async create(context: RequestContext, input: CreateVisitInput): Promise<VisitDetailDto> {
    const { familyId, source } = context;
    await this.check(context, input);
    const familyMemberId = await decideMember(familyId, this.repositories.familyMembers, {
      requested: input.familyMemberId,
    });
    const visit = await this.repositories.visits.create(familyId, {
      ...input,
      familyMemberId,
      source,
    });
    return this.views.visitDetail(familyId, visit);
  }

  /** With another member, the expenses and files of the visit move along. */
  async update(
    context: RequestContext,
    id: string,
    changes: UpdateVisitInput,
  ): Promise<VisitDetailDto> {
    const { familyId } = context;
    const current = await this.repositories.visits.findById(familyId, id);
    if (!current) throw notFound('visit');

    await this.check(context, changes);
    checkTreatmentIds(
      changes,
      current.treatments.map((treatment) => treatment.id),
    );
    const familyMemberId = await decideMember(familyId, this.repositories.familyMembers, {
      requested: changes.familyMemberId,
      current: current.familyMemberId,
    });

    const visit = await this.unitOfWork.run(async () => {
      if (familyMemberId !== current.familyMemberId) await this.move(familyId, id, familyMemberId);
      return this.repositories.visits.update(familyId, id, { ...changes, familyMemberId });
    });
    if (!visit) throw notFound('visit');
    return this.views.visitDetail(familyId, visit);
  }

  private async move(familyId: string, id: string, familyMemberId: string): Promise<void> {
    const { expenses, attachments } = this.repositories;
    const linked = await expenses.listByVisits(familyId, [id]);
    await expenses.moveWithVisit(familyId, id, familyMemberId);
    const links = { visitIds: [id], expenseIds: linked.map((expense) => expense.id) };
    await attachments.moveWithLinks(familyId, links, familyMemberId);
  }

  /** Keeps the visit's expenses and files. The expenses get the visit's clinic. */
  async delete({ familyId }: RequestContext, id: string): Promise<void> {
    const { visits, expenses, attachments } = this.repositories;

    await this.unitOfWork.run(async () => {
      const visit = await visits.findById(familyId, id);
      if (!visit) throw notFound('visit');

      await expenses.detachFromVisit(familyId, id, visit.clinicId);
      await attachments.detachFromVisit(familyId, id);
      await visits.delete(familyId, id);
    });
  }

  async suggestDentists(
    { familyId }: RequestContext,
    { search }: ListDentistsQuery,
  ): Promise<DentistListDto> {
    return {
      items: await this.repositories.visits.dentists(familyId, search, DENTIST_SUGGESTIONS),
    };
  }

  /** The rules that need the current date or other records. Drafts use them before saving. */
  async check({ familyId }: RequestContext, input: UpdateVisitInput): Promise<void> {
    rejectFutureDate('visitDate', input.visitDate, this.clock);
    await requireReference('clinicId', input.clinicId, this.repositories.clinics, familyId);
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
