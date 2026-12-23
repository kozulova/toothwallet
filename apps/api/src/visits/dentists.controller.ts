import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { type RequestContext, VisitService } from '@toothwallet/application';
import {
  type DentistListDto,
  dentistListSchema,
  type ListDentistsQuery,
  listDentistsQuerySchema,
} from '@toothwallet/shared';

import { Documented } from '../http/api-docs.js';
import { Context } from '../http/request-context.js';

@ApiTags('Visits')
@Controller('dentists')
export class DentistsController {
  constructor(@Inject(VisitService) private readonly visits: VisitService) {}

  @Get()
  @Documented({
    summary: 'Suggest up to 20 dentists from earlier visits',
    response: dentistListSchema,
    query: listDentistsQuerySchema,
    problems: [400],
  })
  suggest(
    @Context() context: RequestContext,
    @Query({ schema: listDentistsQuerySchema }) query: ListDentistsQuery,
  ): Promise<DentistListDto> {
    return this.visits.suggestDentists(context, query);
  }
}
