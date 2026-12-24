import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ExpenseService, type RequestContext } from '@toothwallet/application';
import {
  type CreateExpenseInput,
  createExpenseSchema,
  type ExpenseDto,
  expensePageSchema,
  expenseSchema,
  type ExpenseSummaryDto,
  type ExpenseSummaryQuery,
  expenseSummaryQuerySchema,
  expenseSummarySchema,
  type ListExpensesQuery,
  listExpensesQuerySchema,
  type PageOf,
  type UpdateExpenseInput,
  updateExpenseSchema,
} from '@toothwallet/shared';

import { Documented } from '../http/api-docs.js';
import { Context } from '../http/request-context.js';

@ApiTags('Expenses')
@Controller('expenses')
export class ExpensesController {
  constructor(@Inject(ExpenseService) private readonly expenses: ExpenseService) {}

  @Get()
  @Documented({
    summary: 'List expenses',
    response: expensePageSchema,
    query: listExpensesQuerySchema,
    problems: [400],
  })
  list(
    @Context() context: RequestContext,
    @Query({ schema: listExpensesQuerySchema }) query: ListExpensesQuery,
  ): Promise<PageOf<ExpenseDto>> {
    return this.expenses.list(context, query);
  }

  @Post()
  @Documented({
    summary: 'Create an expense',
    response: expenseSchema,
    body: createExpenseSchema,
    status: 201,
    problems: [400, 409, 422],
  })
  create(
    @Context() context: RequestContext,
    @Body({ schema: createExpenseSchema }) input: CreateExpenseInput,
  ): Promise<ExpenseDto> {
    return this.expenses.create(context, input);
  }

  // Must come before ":id", which would match "summary" too.
  @Get('summary')
  @Documented({
    summary: 'Totals by currency, category and month. Currencies are never combined',
    response: expenseSummarySchema,
    query: expenseSummaryQuerySchema,
    problems: [400],
  })
  summarize(
    @Context() context: RequestContext,
    @Query({ schema: expenseSummaryQuerySchema }) query: ExpenseSummaryQuery,
  ): Promise<ExpenseSummaryDto> {
    return this.expenses.summarize(context, query);
  }

  @Get(':id')
  @Documented({ summary: 'Get an expense', response: expenseSchema, problems: [404] })
  get(@Context() context: RequestContext, @Param('id') id: string): Promise<ExpenseDto> {
    return this.expenses.get(context, id);
  }

  @Patch(':id')
  @Documented({
    summary: 'Change some fields of an expense',
    response: expenseSchema,
    body: updateExpenseSchema,
    problems: [400, 404, 409, 422],
  })
  update(
    @Context() context: RequestContext,
    @Param('id') id: string,
    @Body({ schema: updateExpenseSchema }) changes: UpdateExpenseInput,
  ): Promise<ExpenseDto> {
    return this.expenses.update(context, id, changes);
  }

  @Delete(':id')
  @HttpCode(204)
  @Documented({
    summary: 'Delete an expense. Its files are kept and unlinked',
    status: 204,
    problems: [404],
  })
  delete(@Context() context: RequestContext, @Param('id') id: string): Promise<void> {
    return this.expenses.delete(context, id);
  }
}
