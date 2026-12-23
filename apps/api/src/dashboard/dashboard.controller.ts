import { Controller, Get, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DashboardService, type RequestContext } from '@toothwallet/application';
import { type DashboardDto, dashboardSchema } from '@toothwallet/shared';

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
  })
  get(@Context() context: RequestContext): Promise<DashboardDto> {
    return this.dashboard.get(context);
  }
}
