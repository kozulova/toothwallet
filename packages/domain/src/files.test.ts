import { describe, expect, it } from 'vitest';

import { DomainError } from './errors.js';
import { checkFile, MAX_FILE_BYTES, safeFileName } from './files.js';

const bytes = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));
const PDF = bytes('%PDF-1.7');
const JPEG = bytes('\xff\xd8\xff\xe0');
const PNG = bytes('\x89PNG\r\n\x1a\n');
const WEBP = bytes('RIFF\0\0\0\0WEBPVP8 ');

function check(fileName: string, declaredMimeType: string, content: Uint8Array): string {
  try {
    return checkFile({ fileName, declaredMimeType, content });
  } catch (error) {
    if (error instanceof DomainError) return error.code;
    throw error;
  }
}

describe('checkFile', () => {
  it.each([
    ['a.pdf', 'application/pdf', PDF],
    ['a.jpg', 'image/jpeg', JPEG],
    ['a.JPEG', 'image/jpeg', JPEG],
    ['a.png', 'image/png', PNG],
    ['a.webp', 'image/webp', WEBP],
  ])('ATT-1: accepts %s as %s', (name, type, content) => {
    expect(check(name, type, content)).toBe(type);
  });

  it('accepts a file whose type the browser does not know', () => {
    expect(check('a.webp', 'application/octet-stream', WEBP)).toBe('image/webp');
    expect(check('a.webp', '', WEBP)).toBe('image/webp');
  });

  it.each([
    ['an unsupported extension', 'a.svg', 'image/svg+xml', bytes('<svg>')],
    ['a missing extension', 'scan', 'image/png', PNG],
    ['a hidden second extension', 'a.pdf.exe', 'application/pdf', PDF],
    ['another type with a supported name', 'a.png', 'image/png', bytes('<html>')],
    ['a supported type with the wrong name', 'a.png', 'image/png', PDF],
    ['a declared type that does not match', 'a.png', 'text/html', PNG],
    ['content that is cut off', 'a.webp', 'image/webp', bytes('RIFF')],
  ])('refuses %s', (_, name, type, content) => {
    expect(check(name, type, content)).toBe('UNSUPPORTED_FILE_TYPE');
  });

  it('refuses empty files and files above the limit', () => {
    expect(check('a.png', 'image/png', new Uint8Array())).toBe('VALIDATION_ERROR');
    expect(check('a.png', 'image/png', withSize(MAX_FILE_BYTES + 1))).toBe('FILE_TOO_LARGE');
    expect(check('a.png', 'image/png', withSize(MAX_FILE_BYTES))).toBe('image/png');
  });
});

function withSize(size: number): Uint8Array {
  const file = new Uint8Array(size);
  file.set(PNG);
  return file;
}

describe('safeFileName', () => {
  it.each([
    ['Röntgen links (2).png', 'Röntgen links (2).png'],
    ['../../etc/passwd.pdf', 'passwd.pdf'],
    ['C:\\Users\\me\\scan.pdf', 'scan.pdf'],
    ['a"b<c>:d|e?.pdf', 'a_b_c__d_e_.pdf'],
    ['line\r\nbreak\0.pdf', 'linebreak.pdf'],
    ['invoice\u202Efdp.png', 'invoicefdp.png'],
    ['  .hidden .pdf', 'hidden.pdf'],
    ['.pdf', 'file.pdf'],
  ])('turns %j into %j', (name, expected) => {
    expect(safeFileName(name)).toBe(expected);
  });

  it('limits the length, keeps the extension and never splits a character', () => {
    const name = safeFileName(`${'😀'.repeat(300)}.webp`);

    expect(name.length).toBeLessThanOrEqual(255);
    expect(name).toMatch(/😀\.webp$/u);
  });
});
