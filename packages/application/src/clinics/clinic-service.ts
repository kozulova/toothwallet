import { DomainError, notFound } from '@toothwallet/domain';
import type {
  ClinicDto,
  CreateClinicInput,
  ListClinicsQuery,
  PageOf,
  UpdateClinicInput,
} from '@toothwallet/shared';

import type { RequestContext } from '../context.js';
import type { Repositories } from '../repositories.js';
import type { RecordViews } from '../support/record-views.js';
import { plural } from '../support/rules.js';

export class ClinicService {
  constructor(
    private readonly repositories: Repositories,
    private readonly views: RecordViews,
  ) {}

  async list(
    { familyId }: RequestContext,
    { search, page, pageSize }: ListClinicsQuery,
  ): Promise<PageOf<ClinicDto>> {
    const { items, totalItems } = await this.repositories.clinics.list(
      familyId,
      { search },
      { page, pageSize },
    );
    return { items: await this.views.clinics(familyId, items), page, pageSize, totalItems };
  }

  async get({ familyId }: RequestContext, id: string): Promise<ClinicDto> {
    const clinic = await this.repositories.clinics.findById(familyId, id);
    if (!clinic) throw notFound('clinic');
    return this.views.clinic(familyId, clinic);
  }

  async create({ familyId, source }: RequestContext, input: CreateClinicInput): Promise<ClinicDto> {
    const clinic = await this.repositories.clinics.create(familyId, { ...input, source });
    return this.views.clinic(familyId, clinic);
  }

  async update(
    { familyId }: RequestContext,
    id: string,
    changes: UpdateClinicInput,
  ): Promise<ClinicDto> {
    const clinic = await this.repositories.clinics.update(familyId, id, changes);
    if (!clinic) throw notFound('clinic');
    return this.views.clinic(familyId, clinic);
  }

  /**
   * Refuses to delete a clinic that visits or expenses refer to, because that would lose part of
   * the user's history.
   */
  async delete(context: RequestContext, id: string): Promise<void> {
    const clinic = await this.get(context, id);

    if (clinic.visitCount > 0 || clinic.expenseCount > 0) {
      const uses = [
        clinic.visitCount > 0 && plural(clinic.visitCount, 'visit'),
        clinic.expenseCount > 0 && plural(clinic.expenseCount, 'expense'),
      ].filter(Boolean);
      throw new DomainError(
        'CLINIC_IN_USE',
        `This clinic cannot be deleted. It is used by ${uses.join(' and ')}.`,
      );
    }
    await this.repositories.clinics.delete(context.familyId, id);
  }
}
