import { toothName } from '@toothwallet/domain';
import type {
  ToothHistoryDto,
  ToothHistoryQuery,
  ToothOverviewDto,
  ToothOverviewQuery,
} from '@toothwallet/shared';

import type { RequestContext } from '../context.js';
import type { Repositories } from '../repositories.js';
import { clinicReference, type RecordViews, toTreatmentDto } from '../support/record-views.js';

export class ToothService {
  constructor(
    private readonly repositories: Repositories,
    private readonly views: RecordViews,
  ) {}

  /** Only teeth of one person with recorded treatments. */
  async overview(
    { familyId }: RequestContext,
    { memberId }: ToothOverviewQuery,
  ): Promise<ToothOverviewDto> {
    const teeth = await this.repositories.visits.toothUsage(familyId, memberId);
    return { items: teeth.map((tooth) => ({ ...tooth, name: toothName(tooth.toothNumber) })) };
  }

  /** Visits that involved a tooth, with only the treatments of that tooth. Says nothing about cost. */
  async history(
    { familyId }: RequestContext,
    toothNumber: number,
    { memberId, ...page }: ToothHistoryQuery,
  ): Promise<ToothHistoryDto> {
    const visits = await this.repositories.visits.list(familyId, { memberId, toothNumber }, page);
    const clinics = await this.views.clinicsById(familyId, visits.items);

    return {
      toothNumber,
      name: toothName(toothNumber),
      items: visits.items.map((visit) => ({
        visitId: visit.id,
        visitDate: visit.visitDate,
        clinic: clinicReference(clinics, visit.clinicId),
        dentist: visit.dentist,
        treatments: visit.treatments
          .filter((treatment) => treatment.toothNumbers.includes(toothNumber))
          .map(toTreatmentDto),
      })),
      page: page.page,
      pageSize: page.pageSize,
      totalItems: visits.totalItems,
    };
  }
}
