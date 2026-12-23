import { Module } from '@nestjs/common';

import { DentistsController } from './dentists.controller.js';
import { TeethController } from './teeth.controller.js';
import { VisitsController } from './visits.controller.js';

@Module({ controllers: [DentistsController, TeethController, VisitsController] })
export class VisitsModule {}
