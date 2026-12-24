import { toothName } from '@toothwallet/domain';
import {
  attachmentSchema,
  clinicSchema,
  confirmedDraftSchema,
  type ConfirmedDraftDto,
  currencyTotalSchema,
  dentistSchema,
  expenseSchema,
  familyMemberSchema,
  pageOf,
  toothHistorySchema,
  toothOverviewSchema,
  treatmentSchema,
  type TreatmentDto,
  visitDetailSchema,
  visitSchema,
} from '@toothwallet/shared';
import * as z from 'zod';

/**
 * What agents see: the responses of the REST API without fields that only an application needs,
 * and with a name for every tooth, because the numbers alone are easily confused.
 */

const treatmentView = treatmentSchema
  .pick({ type: true, description: true })
  .extend({ teeth: z.array(z.object({ toothNumber: z.int(), name: z.string() })) });

const expenseView = expenseSchema.pick({
  id: true,
  member: true,
  paymentDate: true,
  amount: true,
  currency: true,
  category: true,
  description: true,
  visit: true,
  clinic: true,
});

const clinicView = clinicSchema.pick({
  id: true,
  name: true,
  address: true,
  phone: true,
  notes: true,
  visitCount: true,
  expenseCount: true,
  totalsByCurrency: true,
});

const visitView = visitSchema
  .pick({
    id: true,
    member: true,
    visitDate: true,
    clinic: true,
    dentist: true,
    totalsByCurrency: true,
    attachmentCount: true,
  })
  .extend({ treatments: z.array(treatmentView) });

export const visitDetailView = visitDetailSchema
  .pick({
    id: true,
    member: true,
    visitDate: true,
    clinic: true,
    dentist: true,
    notes: true,
    totalsByCurrency: true,
  })
  .extend({
    treatments: z.array(treatmentView),
    expenses: z.array(expenseView.omit({ member: true, visit: true, clinic: true })),
    attachments: z
      .array(attachmentSchema.pick({ fileName: true, kind: true, mimeType: true }))
      .describe('Names only. File contents are not available'),
  });

export const profileView = z.object({
  visitCount: z.int(),
  clinicCount: z.int(),
  lastVisit: visitView.nullable(),
  treatedTeeth: toothOverviewSchema.shape.items
    .nullable()
    .describe('Null for a whole family, because teeth always belong to one person'),
  totalsByCurrency: z.array(currencyTotalSchema).describe('Everything ever paid, per currency'),
});

export const memberListView = z.object({
  items: z.array(
    familyMemberSchema
      .pick({ id: true, firstName: true, lastName: true, relationship: true })
      .extend({ isArchived: z.boolean().describe('Keeps old records, but gets no new ones') }),
  ),
});

export const visitPageView = pageOf(visitView);
export const expensePageView = pageOf(expenseView);
export const clinicPageView = pageOf(clinicView);

export const toothHistoryView = pageOf(
  z.object({
    visitId: toothHistorySchema.shape.items.element.shape.visitId,
    visitDate: toothHistorySchema.shape.items.element.shape.visitDate,
    clinic: toothHistorySchema.shape.items.element.shape.clinic,
    dentist: dentistSchema.nullable(),
    treatments: z.array(treatmentView),
  }),
).extend({ toothNumber: z.int(), name: z.string() });

export const confirmedView = confirmedDraftSchema.extend({
  visit: visitDetailView.nullable(),
  expense: expenseView.nullable(),
  clinic: clinicView.nullable().describe('Only if a clinic was created'),
});

/** Adds tooth names to the treatments of a record. The view leaves out what it does not list. */
export const withToothNames = <T extends { treatments: TreatmentDto[] }>(record: T) => ({
  ...record,
  treatments: record.treatments.map(({ type, description, toothNumbers }) => ({
    type,
    description,
    teeth: toothNumbers.map((toothNumber) => ({ toothNumber, name: toothName(toothNumber) })),
  })),
});

export const toConfirmedView = ({ visit, ...confirmed }: ConfirmedDraftDto) => ({
  ...confirmed,
  visit: visit && withToothNames(visit),
});
