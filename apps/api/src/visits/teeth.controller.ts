import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { type RequestContext, ToothService } from '@toothwallet/application';
import {
  type ToothHistoryDto,
  type ToothHistoryQuery,
  toothHistoryQuerySchema,
  toothHistorySchema,
  toothNumberParameterSchema,
  type ToothOverviewDto,
  toothOverviewSchema,
} from '@toothwallet/shared';

import { Documented } from '../http/api-docs.js';
import { Context } from '../http/request-context.js';

@ApiTags('Teeth')
@Controller('teeth')
export class TeethController {
  constructor(@Inject(ToothService) private readonly teeth: ToothService) {}

  @Get()
  @Documented({ summary: 'List teeth with recorded treatments', response: toothOverviewSchema })
  overview(@Context() context: RequestContext): Promise<ToothOverviewDto> {
    return this.teeth.overview(context);
  }

  @Get(':toothNumber/history')
  @Documented({
    summary: 'List the treatments of one tooth, newest first',
    response: toothHistorySchema,
    query: toothHistoryQuerySchema,
    problems: [400],
  })
  history(
    @Context() context: RequestContext,
    @Param('toothNumber', { schema: toothNumberParameterSchema }) toothNumber: number,
    @Query({ schema: toothHistoryQuerySchema }) query: ToothHistoryQuery,
  ): Promise<ToothHistoryDto> {
    return this.teeth.history(context, toothNumber, query);
  }
}
