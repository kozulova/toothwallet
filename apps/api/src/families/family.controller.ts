import { Body, Controller, Get, Inject, Patch } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { FamilyService } from '@toothwallet/application';
import {
  type FamilyDto,
  familySchema,
  type UpdateFamilyInput,
  updateFamilySchema,
} from '@toothwallet/shared';

import { Documented } from '../http/api-docs.js';
import { CurrentFamilyId } from '../http/request-context.js';

@ApiTags('Family')
@Controller('families/me')
export class FamilyController {
  constructor(@Inject(FamilyService) private readonly families: FamilyService) {}

  @Get()
  @Documented({
    summary: 'The family of the signed-in user, with its active members',
    response: familySchema,
  })
  get(@CurrentFamilyId() familyId: string): Promise<FamilyDto> {
    return this.families.get(familyId);
  }

  @Patch()
  @Documented({
    summary: 'Rename the family',
    response: familySchema,
    body: updateFamilySchema,
    problems: [400],
  })
  update(
    @CurrentFamilyId() familyId: string,
    @Body({ schema: updateFamilySchema }) changes: UpdateFamilyInput,
  ): Promise<FamilyDto> {
    return this.families.update(familyId, changes);
  }
}
