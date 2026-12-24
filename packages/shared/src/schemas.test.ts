import { describe, expect, it } from 'vitest';
import type { ZodType } from 'zod';

import { createClinicSchema } from './clinics.js';
import { createExpenseSchema, listExpensesQuerySchema, updateExpenseSchema } from './expenses.js';
import { toFieldErrors } from './field-errors.js';
import { createVisitSchema, listVisitsQuerySchema, updateVisitSchema } from './visits.js';

/** "path CODE" for every field error. */
function errors(schema: ZodType, input: unknown): string[] {
  const result = schema.safeParse(input);
  return result.success
    ? []
    : toFieldErrors(result.error.issues, input).map(({ path, code }) => `${path} ${code}`);
}

const ID = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const expense = {
  familyMemberId: ID,
  paymentDate: '2026-12-01',
  amount: '10.50',
  currency: 'EUR',
  category: 'crown',
};

describe('field errors', () => {
  it('names every invalid field with a documented code', () => {
    expect(
      errors(createVisitSchema, {
        visitDate: '2026-02-30',
        clinicId: 'abc',
        dentist: { name: '  ' },
        treatments: [{ type: 'other' }, { type: 'crown', toothNumbers: [16, 19] }, {}],
        notes: 'x'.repeat(5_001),
        userId: ID,
      }).sort(),
    ).toEqual([
      'clinicId INVALID_FORMAT',
      'dentist.name REQUIRED',
      'familyMemberId REQUIRED',
      'notes TOO_LONG',
      'treatments.0.description REQUIRED',
      'treatments.1.toothNumbers.1 INVALID_TOOTH',
      'treatments.2.type REQUIRED',
      'userId INVALID_VALUE',
      'visitDate INVALID_FORMAT',
    ]);
  });

  it.each([undefined, null, [], 'text'])('rejects %j as a body', (input) => {
    expect(errors(createClinicSchema, input)).toHaveLength(1);
  });
});

describe('visits', () => {
  it('needs only a date and a family member', () => {
    expect(errors(createVisitSchema, { visitDate: '2026-12-01', familyMemberId: ID })).toEqual([]);
  });

  it('accepts treatment IDs only when a visit is changed', () => {
    const input = { treatments: [{ id: ID, type: 'crown', toothNumbers: [16, 16] }] };

    expect(errors(updateVisitSchema, input)).toEqual(['treatments.0.toothNumbers INVALID_TOOTH']);
    expect(errors(createVisitSchema, { ...input, visitDate: '2026-12-01' })).toContain(
      'treatments.0.id INVALID_VALUE',
    );
  });
});

describe('expenses', () => {
  it.each([
    [{ amount: 10.5 }, 'amount INVALID_FORMAT'],
    [{ amount: '0' }, 'amount INVALID_AMOUNT'],
    [{ amount: '1,50' }, 'amount INVALID_AMOUNT'],
    [{ amount: '10.505' }, 'amount INVALID_AMOUNT'],
    [{ currency: 'JPY' }, 'amount INVALID_AMOUNT'],
    [{ currency: 'XXX' }, 'currency INVALID_CURRENCY'],
    [{ category: 'food' }, 'category INVALID_VALUE'],
    [{ visitId: ID, clinicId: ID }, 'clinicId INVALID_VALUE'],
  ])('rejects %j', (change, error) => {
    expect(errors(createExpenseSchema, { ...expense, ...change })).toEqual([error]);
  });

  it('needs a family member, unless a visit says who it was', () => {
    const { familyMemberId, ...unknown } = expense;
    expect(familyMemberId).toBe(ID);
    expect(errors(createExpenseSchema, unknown)).toEqual(['familyMemberId REQUIRED']);
    expect(errors(createExpenseSchema, { ...unknown, visitId: ID })).toEqual([]);
    expect(errors(createExpenseSchema, {})).toContain('familyMemberId REQUIRED');
  });

  it('checks both links when an expense is changed', () => {
    expect(errors(updateExpenseSchema, { visitId: ID, clinicId: ID })).toHaveLength(1);
    expect(errors(updateExpenseSchema, { visitId: null, clinicId: ID })).toEqual([]);
  });
});

describe('query parameters', () => {
  it('converts text and fills in defaults', () => {
    expect(listVisitsQuerySchema.parse({ toothNumber: '16', page: '2' })).toEqual({
      toothNumber: 16,
      page: 2,
      pageSize: 20,
      sort: 'newest',
    });
    expect(listExpensesQuerySchema.parse({ linked: 'false' }).linked).toBe(false);
  });

  it.each([
    [{ page: '0' }, 'page INVALID_VALUE'],
    [{ pageSize: '101' }, 'pageSize INVALID_VALUE'],
    [{ page: ['1', '2'] }, 'page INVALID_FORMAT'],
    [{ toothNumber: '19' }, 'toothNumber INVALID_TOOTH'],
    [{ from: '2026-02-01', to: '2026-01-01' }, 'to INVALID_VALUE'],
    [{ clinicId: { $ne: '' } }, 'clinicId INVALID_FORMAT'],
    [{ unknown: '1' }, 'unknown INVALID_VALUE'],
  ])('rejects %j', (query, error) => {
    expect(errors(listVisitsQuerySchema, query)).toEqual([error]);
  });
});
