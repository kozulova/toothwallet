import { Module } from '@nestjs/common';

import { FamilyController } from './family.controller.js';
import { FamilyMembersController } from './family-members.controller.js';

@Module({ controllers: [FamilyController, FamilyMembersController] })
export class FamiliesModule {}
