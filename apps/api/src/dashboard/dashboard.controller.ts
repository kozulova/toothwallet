import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DashboardService, type RequestContext } from '@toothwallet/application';
import {
  type DashboardDto,
  type DashboardQuery,
  dashboardQuerySchema,
  dashboardSchema,
} from '@toothwallet/shared';

import { Documented } from '../http/api-docs.js';
import { Context } from '../http/request-context.js';

@ApiTags('Dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(@Inject(DashboardService) private readonly dashboard: DashboardService) {}

  @Get()
  @Documented({
    summary: 'Counts, totals, recent records and monthly spending',
    response: dashboardSchema,
    query: dashboardQuerySchema,
    problems: [400],
  })
  get(
    @Context() context: RequestContext,
    @Query({ schema: dashboardQuerySchema }) query: DashboardQuery,
  ): Promise<DashboardDto> {
    return this.dashboard.get(context, query);
  }
}
