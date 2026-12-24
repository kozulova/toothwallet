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
  type ToothOverviewQuery,
  toothOverviewQuerySchema,
  toothOverviewSchema,
} from '@toothwallet/shared';

import { Documented } from '../http/api-docs.js';
import { Context } from '../http/request-context.js';

@ApiTags('Teeth')
@Controller('teeth')
export class TeethController {
  constructor(@Inject(ToothService) private readonly teeth: ToothService) {}

  @Get()
  @Documented({
    summary: 'List the treated teeth of one family member',
    response: toothOverviewSchema,
    query: toothOverviewQuerySchema,
    problems: [400],
  })
  overview(
    @Context() context: RequestContext,
    @Query({ schema: toothOverviewQuerySchema }) query: ToothOverviewQuery,
  ): Promise<ToothOverviewDto> {
    return this.teeth.overview(context, query);
  }

  @Get(':toothNumber/history')
  @Documented({
    summary: 'List the treatments of one tooth of one family member, newest first',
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
