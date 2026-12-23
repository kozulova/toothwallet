import { Module } from '@nestjs/common';

import { ClinicsController } from './clinics.controller.js';

@Module({ controllers: [ClinicsController] })
export class ClinicsModule {}
