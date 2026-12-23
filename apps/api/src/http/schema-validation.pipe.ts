import { type ArgumentMetadata, Injectable, type PipeTransform } from '@nestjs/common';
import { validationError } from '@toothwallet/domain';
import { toFieldErrors } from '@toothwallet/shared';

/**
 * Validates every parameter declared with a schema, such as `@Body({ schema })`, and passes on the
 * parsed value. Replaces NestJS's own pipe to report field errors in the documented format.
 */
@Injectable()
export class SchemaValidationPipe implements PipeTransform {
  async transform(value: unknown, { schema }: ArgumentMetadata): Promise<unknown> {
    if (!schema) return value;

    const result = await schema['~standard'].validate(value);
    if (result.issues) throw validationError(...toFieldErrors(result.issues, value));
    return result.value;
  }
}
