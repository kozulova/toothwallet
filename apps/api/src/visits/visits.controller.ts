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
import { type RequestContext, VisitService } from '@toothwallet/application';
import {
  type CreateVisitInput,
  createVisitSchema,
  type ListVisitsQuery,
  listVisitsQuerySchema,
  type PageOf,
  type UpdateVisitInput,
  updateVisitSchema,
  type VisitDetailDto,
  visitDetailSchema,
  type VisitDto,
  visitPageSchema,
} from '@toothwallet/shared';

import { Documented } from '../http/api-docs.js';
import { Context } from '../http/request-context.js';

@ApiTags('Visits')
@Controller('visits')
export class VisitsController {
  constructor(@Inject(VisitService) private readonly visits: VisitService) {}

  @Get()
  @Documented({
    summary: 'List visits',
    response: visitPageSchema,
    query: listVisitsQuerySchema,
    problems: [400],
  })
  list(
    @Context() context: RequestContext,
    @Query({ schema: listVisitsQuerySchema }) query: ListVisitsQuery,
  ): Promise<PageOf<VisitDto>> {
    return this.visits.list(context, query);
  }

  @Post()
  @Documented({
    summary: 'Create a visit',
    response: visitDetailSchema,
    body: createVisitSchema,
    status: 201,
    problems: [400, 409, 422],
  })
  create(
    @Context() context: RequestContext,
    @Body({ schema: createVisitSchema }) input: CreateVisitInput,
  ): Promise<VisitDetailDto> {
    return this.visits.create(context, input);
  }

  @Get(':id')
  @Documented({
    summary: 'Get a visit with its clinic, expenses and files',
    response: visitDetailSchema,
    problems: [404],
  })
  get(@Context() context: RequestContext, @Param('id') id: string): Promise<VisitDetailDto> {
    return this.visits.get(context, id);
  }

  @Patch(':id')
  @Documented({
    summary: 'Change some fields of a visit',
    response: visitDetailSchema,
    body: updateVisitSchema,
    problems: [400, 404, 409, 422],
  })
  update(
    @Context() context: RequestContext,
    @Param('id') id: string,
    @Body({ schema: updateVisitSchema }) changes: UpdateVisitInput,
  ): Promise<VisitDetailDto> {
    return this.visits.update(context, id, changes);
  }

  @Delete(':id')
  @HttpCode(204)
  @Documented({
    summary: 'Delete a visit. Its expenses and files are kept and unlinked',
    status: 204,
    problems: [404],
  })
  delete(@Context() context: RequestContext, @Param('id') id: string): Promise<void> {
    return this.visits.delete(context, id);
  }
}
