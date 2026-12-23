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
import { ClinicService, type RequestContext } from '@toothwallet/application';
import {
  type ClinicDto,
  clinicPageSchema,
  clinicSchema,
  type CreateClinicInput,
  createClinicSchema,
  type ListClinicsQuery,
  listClinicsQuerySchema,
  type PageOf,
  type UpdateClinicInput,
  updateClinicSchema,
} from '@toothwallet/shared';

import { Documented } from '../http/api-docs.js';
import { Context } from '../http/request-context.js';

@ApiTags('Clinics')
@Controller('clinics')
export class ClinicsController {
  constructor(@Inject(ClinicService) private readonly clinics: ClinicService) {}

  @Get()
  @Documented({
    summary: 'List clinics by name, with visits and spending',
    response: clinicPageSchema,
    query: listClinicsQuerySchema,
    problems: [400],
  })
  list(
    @Context() context: RequestContext,
    @Query({ schema: listClinicsQuerySchema }) query: ListClinicsQuery,
  ): Promise<PageOf<ClinicDto>> {
    return this.clinics.list(context, query);
  }

  @Post()
  @Documented({
    summary: 'Create a clinic',
    response: clinicSchema,
    body: createClinicSchema,
    status: 201,
    problems: [400],
  })
  create(
    @Context() context: RequestContext,
    @Body({ schema: createClinicSchema }) input: CreateClinicInput,
  ): Promise<ClinicDto> {
    return this.clinics.create(context, input);
  }

  @Get(':id')
  @Documented({ summary: 'Get a clinic', response: clinicSchema, problems: [404] })
  get(@Context() context: RequestContext, @Param('id') id: string): Promise<ClinicDto> {
    return this.clinics.get(context, id);
  }

  @Patch(':id')
  @Documented({
    summary: 'Change some fields of a clinic',
    response: clinicSchema,
    body: updateClinicSchema,
    problems: [400, 404],
  })
  update(
    @Context() context: RequestContext,
    @Param('id') id: string,
    @Body({ schema: updateClinicSchema }) changes: UpdateClinicInput,
  ): Promise<ClinicDto> {
    return this.clinics.update(context, id, changes);
  }

  @Delete(':id')
  @HttpCode(204)
  @Documented({
    summary: 'Delete a clinic that no visit or expense uses',
    status: 204,
    problems: [404, 409],
  })
  delete(@Context() context: RequestContext, @Param('id') id: string): Promise<void> {
    return this.clinics.delete(context, id);
  }
}
