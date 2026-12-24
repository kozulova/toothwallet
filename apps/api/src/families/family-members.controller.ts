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
import { FamilyMemberService } from '@toothwallet/application';
import {
  type CreateFamilyMemberInput,
  createFamilyMemberSchema,
  type FamilyMemberDto,
  type FamilyMemberListDto,
  familyMemberListSchema,
  familyMemberSchema,
  type ListFamilyMembersQuery,
  listFamilyMembersQuerySchema,
  type UpdateFamilyMemberInput,
  updateFamilyMemberSchema,
} from '@toothwallet/shared';

import { Documented } from '../http/api-docs.js';
import { CurrentFamilyId } from '../http/request-context.js';

@ApiTags('Family')
@Controller('families/me/members')
export class FamilyMembersController {
  constructor(@Inject(FamilyMemberService) private readonly members: FamilyMemberService) {}

  @Get()
  @Documented({
    summary: 'List the active members, or the archived ones',
    response: familyMemberListSchema,
    query: listFamilyMembersQuerySchema,
    problems: [400],
  })
  list(
    @CurrentFamilyId() familyId: string,
    @Query({ schema: listFamilyMembersQuerySchema }) query: ListFamilyMembersQuery,
  ): Promise<FamilyMemberListDto> {
    return this.members.list(familyId, query);
  }

  @Post()
  @Documented({
    summary: 'Add a member',
    response: familyMemberSchema,
    body: createFamilyMemberSchema,
    status: 201,
    problems: [400],
  })
  create(
    @CurrentFamilyId() familyId: string,
    @Body({ schema: createFamilyMemberSchema }) input: CreateFamilyMemberInput,
  ): Promise<FamilyMemberDto> {
    return this.members.create(familyId, input);
  }

  @Get(':id')
  @Documented({
    summary: 'Get an active member',
    response: familyMemberSchema,
    problems: [404],
  })
  get(@CurrentFamilyId() familyId: string, @Param('id') id: string): Promise<FamilyMemberDto> {
    return this.members.get(familyId, id);
  }

  @Patch(':id')
  @Documented({
    summary: 'Change some fields of an active member',
    response: familyMemberSchema,
    body: updateFamilyMemberSchema,
    problems: [400, 404],
  })
  update(
    @CurrentFamilyId() familyId: string,
    @Param('id') id: string,
    @Body({ schema: updateFamilyMemberSchema }) changes: UpdateFamilyMemberInput,
  ): Promise<FamilyMemberDto> {
    return this.members.update(familyId, id, changes);
  }

  @Delete(':id')
  @HttpCode(204)
  @Documented({
    summary: 'Archive a member. Nothing is deleted',
    status: 204,
    problems: [404, 409],
  })
  archive(@CurrentFamilyId() familyId: string, @Param('id') id: string): Promise<void> {
    return this.members.archive(familyId, id);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @Documented({
    summary: 'Make an archived member active again',
    response: familyMemberSchema,
    problems: [404],
  })
  restore(@CurrentFamilyId() familyId: string, @Param('id') id: string): Promise<FamilyMemberDto> {
    return this.members.restore(familyId, id);
  }
}
