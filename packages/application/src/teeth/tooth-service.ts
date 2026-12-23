import { toothName } from '@toothwallet/domain';
import type { ToothHistoryDto, ToothHistoryQuery, ToothOverviewDto } from '@toothwallet/shared';

import type { RequestContext } from '../context.js';
import type { Repositories } from '../repositories.js';
import { clinicReference, type RecordViews, toTreatmentDto } from '../support/record-views.js';

export class ToothService {
  constructor(
    private readonly repositories: Repositories,
    private readonly views: RecordViews,
  ) {}

  /** Only teeth with recorded treatments. */
  async overview({ ownerId }: RequestContext): Promise<ToothOverviewDto> {
    const teeth = await this.repositories.visits.toothUsage(ownerId);
    return { items: teeth.map((tooth) => ({ ...tooth, name: toothName(tooth.toothNumber) })) };
  }

  /** Visits that involved a tooth, with only the treatments of that tooth. Says nothing about cost. */
  async history(
    { ownerId }: RequestContext,
    toothNumber: number,
    page: ToothHistoryQuery,
  ): Promise<ToothHistoryDto> {
    const visits = await this.repositories.visits.list(ownerId, { toothNumber }, page);
    const clinics = await this.views.clinicsById(ownerId, visits.items);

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
