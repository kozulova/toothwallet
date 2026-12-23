# PROMPT 10 — TOOTHWALLET QUALITY REVIEW

Act as an independent Senior Software Engineer.

Review the complete Toothwallet application.

Read all documentation and inspect the implementation.

## 1. Architecture review

Check:

- Monorepo structure.
- Module boundaries.
- Shared application services.
- Domain logic.
- Repository implementations.
- REST API.
- MCP server.
- MongoDB models.
- Frontend architecture.

Identify unnecessary abstractions and duplicated logic.

## 2. Functional review

Verify:

Dental visits:

- Create.
- Read.
- Update.
- Delete.
- Multiple treatments.
- Tooth selection.
- Clinic association.

Expenses:

- Create.
- Read.
- Update.
- Delete.
- Currency support.
- Filtering.
- Grouped summaries.

Clinics:

- CRUD.
- Visit associations.

Attachments:

- Upload.
- View.
- Download.
- Delete.

PDF:

- Export.
- Correct data.
- Currency grouping.

MCP:

- Read tools.
- Prepare tools.
- Confirm tools.
- Cancel tools.
- Validation.
- Error handling.

## 3. Data correctness

Check:

- Decimal128 monetary values.
- No floating-point money calculations.
- No mixed-currency totals.
- Correct FDI numbering.
- Correct date handling.
- Correct MongoDB indexes.
- No unintended data duplication.

## 4. Frontend review

Check:

- Responsive behavior.
- Navigation.
- Forms.
- Validation.
- Loading states.
- Empty states.
- Error states.
- Accessibility.
- UX consistency.

## 5. MCP review

Check:

- MCP protocol behavior.
- Tool descriptions.
- Structured responses.
- Draft expiration.
- Confirmation workflow.
- Idempotency.
- Missing-field handling.
- Ambiguous input handling.

## 6. Testing

Run:

- Unit tests.
- Integration tests.
- Frontend tests.
- API tests.
- MCP tests.
- TypeScript checks.
- ESLint.
- Production builds.

Fix all issues that can be fixed within the current scope.

Do not silently introduce architectural changes.

## 7. Final report

Create docs/QUALITY_REPORT.md.

Include:

- Implemented features.
- Test results.
- Known bugs.
- Technical debt.
- Architectural concerns.
- Missing functionality.
- Recommended next steps.

Do not claim production readiness.

This is a learning MVP, not a production-ready medical records platform.
