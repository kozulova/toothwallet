# PROMPT 7 — TOOTHWALLET FILE STORAGE AND PDF EXPORT

Implement file attachments and dental history PDF export.

Read:

- CLAUDE.md
- docs/ARCHITECTURE.md
- docs/REQUIREMENTS.md

## 1. File storage

Use an S3-compatible storage abstraction.

Cloudflare R2 may be used later for deployment.

For local development, provide a simple local storage implementation.

Do not store binary files directly in MongoDB.

Support:

- JPG.
- PNG.
- WebP.
- PDF.

Add:

- File size limits.
- MIME validation.
- File extension validation.
- Safe file naming.
- Upload progress.
- Download functionality.
- Delete functionality.

## 2. Attachment relationships

Attachments may belong to:

- A dental visit.
- An expense.

Store metadata in MongoDB.

Keep storage provider details outside business logic.

## 3. Frontend

Users should be able to:

- Upload documents.
- View attached files.
- Download files.
- Delete files.
- See upload status.
- See validation errors.

## 4. PDF export

Implement:

GET /exports/dental-history

The PDF should include:

- Export date.
- Dental visit timeline.
- Treatment descriptions.
- Tooth numbers.
- Clinic information.
- Expenses grouped by currency.
- Attachment references.

Do not combine different currencies.

Use a professional, readable layout.

## 5. Tests

Test:

- File validation.
- Upload behavior.
- Delete behavior.
- PDF generation.
- Currency grouping.
- Invalid file types.
- File size limits.

Do not introduce public file access.

Update the documentation.
