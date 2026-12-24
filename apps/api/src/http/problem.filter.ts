import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
  PayloadTooLargeException,
} from '@nestjs/common';
import { DomainError, fileTooLarge } from '@toothwallet/domain';
import type { Request, Response } from 'express';

import { ForbiddenOriginError, sendProblem } from './problem.js';

/** Turns every error into a documented problem response. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const request = host.switchToHttp().getRequest<Request>();
    const response = host.switchToHttp().getResponse<Response>();

    // Raised while the file is still arriving, before any business rule runs.
    if (
      exception instanceof PayloadTooLargeException &&
      request.is('multipart/form-data') !== false
    ) {
      const { code, message } = fileTooLarge();
      sendProblem(response, code, message);
      return;
    }

    if (exception instanceof DomainError) {
      sendProblem(response, exception.code, exception.message, exception.fieldErrors);
      return;
    }
    if (exception instanceof ForbiddenOriginError) {
      sendProblem(response, 'FORBIDDEN_ORIGIN', exception.message);
      return;
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status === 429) {
        sendProblem(response, 'TOO_MANY_REQUESTS', 'Wait a minute and try again.');
        return;
      }
      if (status === 404) {
        sendProblem(response, 'NOT_FOUND', 'The requested address does not exist.');
        return;
      }
      if (status < 500) {
        sendProblem(response, 'VALIDATION_ERROR', 'The request could not be understood.');
        return;
      }
    }

    this.logger.error(exception);
    sendProblem(response, 'INTERNAL_ERROR', 'Something went wrong. See the API log for details.');
  }
}
