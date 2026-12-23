import { DomainError, validationError } from './errors.js';
import { ATTACHMENT_MIME_TYPES, type AttachmentMimeType, MAX_LENGTH } from './records.js';

export const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Accepted file name extensions. The first one of each type is the usual one. */
export const FILE_EXTENSIONS: Record<AttachmentMimeType, readonly string[]> = {
  'application/pdf': ['pdf'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
};

/** What browsers send when they do not know the type of a file. */
const UNKNOWN_MIME_TYPES = ['', 'application/octet-stream'];

/** The type that the extension of a file name stands for, if it is supported. */
export function mimeTypeOfName(fileName: string): AttachmentMimeType | undefined {
  const extension = splitExtension(fileName).extension.slice(1).toLowerCase();
  return ATTACHMENT_MIME_TYPES.find((type) => FILE_EXTENSIONS[type].includes(extension));
}

/** The type that the first bytes of a file show, if it is supported. */
export function mimeTypeOfContent(content: Uint8Array): AttachmentMimeType | undefined {
  const startsWith = (signature: string, offset = 0) =>
    [...signature].every((char, index) => content[offset + index] === char.charCodeAt(0));

  if (startsWith('%PDF-')) return 'application/pdf';
  if (startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (startsWith('RIFF') && startsWith('WEBP', 8)) return 'image/webp';
  return undefined;
}

function unsupportedFileType(): DomainError {
  return new DomainError(
    'UNSUPPORTED_FILE_TYPE',
    "This file type isn't supported. Use PDF, JPEG, PNG or WebP.",
  );
}

export function fileTooLarge(): DomainError {
  return new DomainError(
    'FILE_TOO_LARGE',
    `This file is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB.`,
  );
}

/**
 * Accepts a file only if its extension, the type the sender declared and its actual content agree.
 * Returns the type. A renamed file is refused, so a stored type can always be trusted.
 */
export function checkFile(file: {
  fileName: string;
  declaredMimeType: string;
  content: Uint8Array;
}): AttachmentMimeType {
  if (file.content.length === 0) {
    throw validationError({ path: 'file', code: 'INVALID_VALUE', message: 'This file is empty.' });
  }
  if (file.content.length > MAX_FILE_BYTES) throw fileTooLarge();

  const mimeType = mimeTypeOfName(file.fileName);
  if (!mimeType) throw unsupportedFileType();

  const declared = file.declaredMimeType.toLowerCase();
  const declaredMatches = declared === mimeType || UNKNOWN_MIME_TYPES.includes(declared);
  if (!declaredMatches || mimeTypeOfContent(file.content) !== mimeType) {
    throw new DomainError(
      'UNSUPPORTED_FILE_TYPE',
      'The content of this file does not match its name. It may be damaged or renamed.',
    );
  }
  return mimeType;
}

/**
 * Makes a file name safe to show and to save on any system: no folders, no control or
 * text-direction characters, nothing Windows refuses, and a limited length.
 */
export function safeFileName(fileName: string): string {
  const cleaned = fileName
    .normalize('NFC')
    .replace(/^.*[/\\]/s, '')
    .replace(/[\p{Cc}\p{Cs}\p{Bidi_Control}\p{Zl}\p{Zp}\uFEFF]/gu, '')
    .replace(/[<>:"|?*]/g, '_')
    .replace(/\s+/g, ' ');
  const { stem, extension } = splitExtension(cleaned);
  const usableStem = stem.replace(/^[. ]+|[. ]+$/g, '') || 'file';
  return truncate(usableStem, MAX_LENGTH.fileName - extension.length) + extension;
}

function splitExtension(fileName: string): { stem: string; extension: string } {
  const extension = /\.[^.]*$/.exec(fileName)?.[0] ?? '';
  return { stem: fileName.slice(0, fileName.length - extension.length), extension };
}

/** Never cuts a character that needs two UTF-16 units in half. */
function truncate(text: string, length: number): string {
  let result = '';
  for (const character of text) {
    if (result.length + character.length > length) break;
    result += character;
  }
  return result;
}
