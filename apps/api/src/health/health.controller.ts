import { Controller, Get, HttpStatus, Inject, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { HealthService } from '@toothwallet/application';
import { type HealthReport, healthReportSchema } from '@toothwallet/shared';
import type { Response } from 'express';

import { Public } from '../auth/access-token.guard.js';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(@Inject(HealthService) private readonly healthService: HealthService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Check that the API and its database are available' })
  @ApiResponse({ status: 200, description: 'Available', standardSchema: healthReportSchema })
  @ApiResponse({
    status: 503,
    description: 'The database is unavailable',
    standardSchema: healthReportSchema,
  })
  async getHealth(@Res({ passthrough: true }) response: Response): Promise<HealthReport> {
    const report = await this.healthService.getHealth();
    response.status(report.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return report;
  }
}
