import { Controller, Get, Inject, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ExportService, type RequestContext } from '@toothwallet/application';
import {
  type DentalHistoryExportDto,
  dentalHistoryExportSchema,
  type ExportQuery,
  exportQuerySchema,
} from '@toothwallet/shared';
import type { Response } from 'express';

import { Documented } from '../http/api-docs.js';
import { Context } from '../http/request-context.js';
import { renderDentalHistory } from './dental-history-pdf.js';
import { localDay } from './pdf-text.js';

@ApiTags('Exports')
@Controller('exports')
export class ExportsController {
  constructor(@Inject(ExportService) private readonly exports: ExportService) {}

  @Get('dental-history')
  @Documented({
    summary: 'Download the dental history of one family member as PDF, or as JSON with format=json',
    files: ['application/pdf'],
    response: dentalHistoryExportSchema,
    query: exportQuerySchema,
    problems: [400, 404],
  })
  async dentalHistory(
    @Context() context: RequestContext,
    @Query({ schema: exportQuerySchema }) { format, name, language, ...query }: ExportQuery,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DentalHistoryExportDto | StreamableFile> {
    const history = await this.exports.dentalHistory(context, query);
    response.attachment(`toothwallet-history-${localDay(history.exportedAt)}.${format}`);
    if (format === 'json') return history;

    const pdf = await renderDentalHistory(history, { name, language });
    return new StreamableFile(pdf, { length: pdf.length });
  }
}
