import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  type CreateExpenseInput,
  type ExpenseDto,
  expensePageSchema,
  expenseSchema,
  expenseSummarySchema,
} from '@toothwallet/shared';

import { usePagedList } from '@/hooks/use-paged-list';
import { useRecordMutation } from '@/hooks/use-record-mutation';
import { api, type QueryParameters } from '@/lib/api-client';

export const useExpenses = (filters: QueryParameters) =>
  usePagedList('/expenses', expensePageSchema, filters);

export function useExpenseSummary(filters: QueryParameters = {}) {
  return useQuery({
    queryKey: ['expenses', 'summary', filters],
    queryFn: ({ signal }) => api.get('/expenses/summary', expenseSummarySchema, filters, signal),
    placeholderData: keepPreviousData,
  });
}

export function useExpense(id: string) {
  return useQuery({
    queryKey: ['expenses', 'detail', id],
    queryFn: ({ signal }) => api.get(`/expenses/${id}`, expenseSchema, {}, signal),
  });
}

export function useSaveExpense(id?: string) {
  return useRecordMutation((input: CreateExpenseInput) =>
    id
      ? api.patch(`/expenses/${id}`, expenseSchema, input)
      : api.post('/expenses', expenseSchema, input),
  );
}

export function useDeleteExpense() {
  return useRecordMutation(({ id }: ExpenseDto) => api.delete(`/expenses/${id}`), {
    removes: ({ id }) => ['expenses', 'detail', id],
  });
}
