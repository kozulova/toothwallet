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
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { AttachmentService, FileService, type RequestContext } from '@toothwallet/application';
import { ATTACHMENT_MIME_TYPES, MAX_FILE_BYTES, validationError } from '@toothwallet/domain';
import {
  type AttachmentContentQuery,
  attachmentContentQuerySchema,
  type AttachmentDto,
  attachmentPageSchema,
  attachmentSchema,
  type ListAttachmentsQuery,
  listAttachmentsQuerySchema,
  type PageOf,
  type UpdateAttachmentInput,
  updateAttachmentSchema,
  type UploadAttachmentInput,
  uploadAttachmentSchema,
} from '@toothwallet/shared';
import type { Response } from 'express';

import { Documented } from '../http/api-docs.js';
import { Context } from '../http/request-context.js';

/** The parts of multer's result that are used here. */
interface ReceivedFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}

/** Keeps the upload in memory and stops reading as soon as it exceeds a limit. */
const receiveFile = FileInterceptor('file', {
  limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 5, fieldSize: 1_000 },
  // Browsers send file names as UTF-8. Without this, "Röntgen.png" arrives garbled.
  defParamCharset: 'utf8',
});

@ApiTags('Attachments')
@Controller('attachments')
export class AttachmentsController {
  constructor(
    @Inject(AttachmentService) private readonly attachments: AttachmentService,
    @Inject(FileService) private readonly files: FileService,
  ) {}

  @Get()
  @Documented({
    summary: 'List file descriptions, newest first',
    response: attachmentPageSchema,
    query: listAttachmentsQuerySchema,
    problems: [400],
  })
  list(
    @Context() context: RequestContext,
    @Query({ schema: listAttachmentsQuerySchema }) query: ListAttachmentsQuery,
  ): Promise<PageOf<AttachmentDto>> {
    return this.attachments.list(context, query);
  }

  @Get(':id')
  @Documented({
    summary: 'Get a file description',
    response: attachmentSchema,
    problems: [404],
  })
  get(@Context() context: RequestContext, @Param('id') id: string): Promise<AttachmentDto> {
    return this.attachments.get(context, id);
  }

  @Post()
  @UseInterceptors(receiveFile)
  @Documented({
    summary: 'Upload a file: PDF, JPEG, PNG or WebP, up to 20 MB',
    response: attachmentSchema,
    upload: uploadAttachmentSchema,
    status: 201,
    problems: [400, 409, 413, 415, 422],
  })
  upload(
    @Context() context: RequestContext,
    @UploadedFile() file: ReceivedFile | undefined,
    @Body({ schema: uploadAttachmentSchema }) fields: UploadAttachmentInput,
  ): Promise<AttachmentDto> {
    if (!file) {
      throw validationError({ path: 'file', code: 'REQUIRED', message: 'This field is required.' });
    }
    const { originalname, mimetype, buffer } = file;
    return this.files.upload(
      context,
      { fileName: originalname, declaredMimeType: mimetype, content: buffer },
      fields,
    );
  }

  @Get(':id/content')
  @Documented({
    summary: 'Open or download a file',
    files: ATTACHMENT_MIME_TYPES,
    query: attachmentContentQuerySchema,
    problems: [400, 404],
  })
  async content(
    @Context() context: RequestContext,
    @Param('id') id: string,
    @Query({ schema: attachmentContentQuerySchema }) { download }: AttachmentContentQuery,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { attachment, content } = await this.files.open(context, id);
    // Encodes the file name safely, also for names with quotes or non-Latin letters.
    response.attachment(attachment.fileName).type(attachment.mimeType);
    if (!download) {
      const disposition = String(response.getHeader('Content-Disposition'));
      response.setHeader('Content-Disposition', disposition.replace('attachment', 'inline'));
    }
    return new StreamableFile(content, { length: content.length });
  }

  @Patch(':id')
  @Documented({
    summary: 'Change the kind of a file or what it is linked to',
    response: attachmentSchema,
    body: updateAttachmentSchema,
    problems: [400, 404, 409, 422],
  })
  update(
    @Context() context: RequestContext,
    @Param('id') id: string,
    @Body({ schema: updateAttachmentSchema }) changes: UpdateAttachmentInput,
  ): Promise<AttachmentDto> {
    return this.attachments.update(context, id, changes);
  }

  @Delete(':id')
  @HttpCode(204)
  @Documented({ summary: 'Delete a file permanently', status: 204, problems: [404] })
  delete(@Context() context: RequestContext, @Param('id') id: string): Promise<void> {
    return this.files.delete(context, id);
  }
}
