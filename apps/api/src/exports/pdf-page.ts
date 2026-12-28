import { fileURLToPath } from 'node:url';

import PDFDocument from 'pdfkit';

const font = (path: string) =>
  fileURLToPath(import.meta.resolve(`@expo-google-fonts/noto-sans/${path}`));
const REGULAR = font('400Regular/NotoSans_400Regular.ttf');
const BOLD = font('600SemiBold/NotoSans_600SemiBold.ttf');

/** The light colors of docs/DESIGN_SYSTEM.md, on white paper. */
export const COLORS = {
  text: '#25282B',
  muted: '#5C6064',
  primary: '#1F6F73',
  line: '#DEDBD4',
};

const MARGIN = 50;
const FOOTER_HEIGHT = 34;

export interface TextStyle {
  size?: number;
  bold?: boolean;
  color?: string;
  align?: 'left' | 'right';
}

export interface Column {
  title: string;
  /** Share of the page width, from 0 to 1. */
  width: number;
  align?: 'left' | 'right';
}

/** One paragraph of a block, with the space above it. */
export interface Paragraph {
  text: string;
  style?: TextStyle;
  gap?: number;
}

/**
 * Writes text and tables from top to bottom on A4 pages. It knows nothing about dental data.
 * `top` moves down with everything that is added.
 */
export class PdfPage {
  readonly left = MARGIN;
  readonly width: number;
  private readonly document: PDFKit.PDFDocument;

  constructor(title: string, language: string) {
    this.document = new PDFDocument({
      size: 'A4',
      margins: { top: MARGIN, left: MARGIN, right: MARGIN, bottom: MARGIN + FOOTER_HEIGHT },
      bufferPages: true,
      lang: language,
      displayTitle: true,
      font: REGULAR,
      info: { Title: title, Creator: 'Toothwallet', Producer: 'Toothwallet' },
    });
    this.width = this.document.page.width - 2 * MARGIN;
  }

  get top(): number {
    return this.document.y;
  }

  space(height: number): void {
    this.document.y += height;
  }

  /** Starts a new page unless this much space is left. */
  keepTogether(height: number): void {
    const { page } = this.document;
    const usable = page.height - page.margins.top - page.margins.bottom;
    // Something taller than a page flows over pages by itself.
    if (height <= usable && this.top + height > page.height - page.margins.bottom) {
      this.document.addPage();
    }
  }

  text(text: string, style: TextStyle = {}, x = this.left, width = this.width): void {
    this.apply(style).text(text, x, this.top, { width, align: style.align ?? 'left' });
  }

  line(color = COLORS.line): void {
    const { left, top, width } = this;
    this.document
      .moveTo(left, top)
      .lineTo(left + width, top)
      .lineWidth(0.75)
      .stroke(color);
  }

  heading(text: string): void {
    // A heading never stays alone at the end of a page.
    this.keepTogether(110);
    this.space(26);
    this.text(text, { size: 15, bold: true, color: COLORS.primary });
    this.space(6);
    this.line();
    this.space(10);
  }

  /** A label on the left with paragraphs on the right, kept on one page if they fit. */
  entry(label: string, labelWidth: number, paragraphs: readonly Paragraph[]): void {
    const x = this.left + labelWidth;
    const width = this.width - labelWidth;
    const height = paragraphs.reduce(
      (sum, { text, style, gap = 0 }) => sum + gap + this.heightOf(text, style, width),
      0,
    );
    this.keepTogether(height);

    const start = this.top;
    this.text(label, { bold: true }, this.left, labelWidth - 12);
    this.document.y = start;
    for (const { text, style, gap = 0 } of paragraphs) {
      this.space(gap);
      this.text(text, style, x, width);
    }
  }

  /** Repeats the column titles on every page. The last row can be a total. */
  table(columns: readonly Column[], rows: readonly string[][], total?: readonly string[]): void {
    const header = () =>
      this.row(
        columns,
        columns.map(({ title }) => title),
        { color: COLORS.muted, size: 8.5 },
      );
    header();
    for (const cells of rows) {
      const height = this.rowHeight(columns, cells, {});
      const pages = this.pageCount;
      this.keepTogether(height);
      if (this.pageCount > pages) header();
      this.row(columns, cells, {});
    }
    if (total) {
      this.keepTogether(this.rowHeight(columns, total, { bold: true }));
      this.row(columns, total, { bold: true });
    }
  }

  /** Adds the footer to every page and returns the finished file. */
  async finish(footer: (page: number, pages: number) => [left: string, right: string]) {
    const { count } = this.document.bufferedPageRange();
    for (let index = 0; index < count; index += 1) {
      const page = this.document.switchToPage(index);
      // Without this, writing below the margin would add a page.
      page.margins.bottom = 0;
      this.document.y = page.height - MARGIN - 10;
      const y = this.top;
      const style = { size: 8, color: COLORS.muted };
      const [left, right] = footer(index + 1, count);
      this.text(left, style, this.left, this.width - 90);
      this.document.y = y;
      this.text(right, { ...style, align: 'right' }, this.left + this.width - 90, 90);
    }

    const chunks: Buffer[] = [];
    this.document.on('data', (chunk: Buffer) => chunks.push(chunk));
    return new Promise<Buffer>((resolve, reject) => {
      this.document.on('end', () => resolve(Buffer.concat(chunks)));
      this.document.on('error', reject);
      this.document.end();
    });
  }

  private get pageCount(): number {
    return this.document.bufferedPageRange().count;
  }

  private apply({ size = 10, bold = false, color = COLORS.text }: TextStyle): PDFKit.PDFDocument {
    return this.document
      .font(bold ? BOLD : REGULAR)
      .fontSize(size)
      .fillColor(color);
  }

  private heightOf(text: string, style: TextStyle | undefined, width: number): number {
    return this.apply(style ?? {}).heightOfString(text, { width });
  }

  private rowHeight(columns: readonly Column[], cells: readonly string[], style: TextStyle) {
    const heights = columns.map((column, index) =>
      this.heightOf(cells[index] ?? '', style, this.cellWidth(column)),
    );
    return Math.max(...heights) + 11;
  }

  private row(columns: readonly Column[], cells: readonly string[], style: TextStyle): void {
    const start = this.top;
    const height = this.rowHeight(columns, cells, style);
    let x = this.left;
    columns.forEach((column, index) => {
      this.document.y = start;
      const align = column.align ?? 'left';
      this.text(cells[index] ?? '', { ...style, align }, x, this.cellWidth(column));
      x += column.width * this.width;
    });
    this.document.y = start + height - 6;
    this.line();
    this.document.y = start + height;
  }

  private cellWidth({ width, align }: Column): number {
    return width * this.width - (align === 'right' ? 0 : 12);
  }
}
