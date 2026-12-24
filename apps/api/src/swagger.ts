import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { PRODUCT } from '@toothwallet/shared';

/** Swagger UI at /api/docs, OpenAPI JSON at /api/docs-json. */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle(`${PRODUCT.name} API`)
    .setDescription(`${PRODUCT.tagline} Local use only.`)
    .addBearerAuth()
    // All endpoints need the access token, except those that say so in their description.
    .addSecurityRequirements('bearer')
    .addCookieAuth('toothwallet_refresh')
    .setVersion(PRODUCT.version)
    .build();

  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config));
}
