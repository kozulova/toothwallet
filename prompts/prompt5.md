# PROMPT 5 — TOOTHWALLET REST API

Implement the REST API using NestJS and TypeScript.

Read:

- CLAUDE.md
- docs/API_SPEC.md
- docs/DATA_MODEL.md
- docs/ARCHITECTURE.md

## 1. Scope

This is a local single-user learning MVP.

Do not implement:

- Registration.
- Login.
- Authentication.
- OAuth.
- Multi-user authorization.

Do not accept userId from request bodies.

Keep business logic independent from HTTP controllers.

## 2. Modules

Implement:

- VisitsModule.
- ExpensesModule.
- ClinicsModule.
- AttachmentsModule.
- DashboardModule.
- ExportsModule.

## 3. Dental visits endpoints

GET /visits
POST /visits
GET /visits/:id
PATCH /visits/:id
DELETE /visits/:id

Support:

- Pagination.
- Sorting.
- Date filtering.
- Clinic filtering.
- Treatment filtering.
- Tooth filtering.

## 4. Expenses endpoints

GET /expenses
POST /expenses
GET /expenses/:id
PATCH /expenses/:id
DELETE /expenses/:id

GET /expenses/summary

Support:

- Date filters.
- Category filters.
- Currency filters.
- Clinic filters.
- Visit filters.

Financial summaries must group values by currency.

## 5. Clinics endpoints

GET /clinics
POST /clinics
GET /clinics/:id
PATCH /clinics/:id
DELETE /clinics/:id

Do not allow deleting a clinic if it has related visits without an explicit handling strategy.

## 6. Dashboard

GET /dashboard

Return:

- Visit count.
- Clinic count.
- Expense totals grouped by currency.
- Recent visits.
- Recent expenses.
- Monthly expense data grouped by currency.

## 7. Application architecture

Use:

- NestJS modules.
- DTOs.
- Validation.
- Application services.
- Repository interfaces.
- Consistent error responses.
- Swagger/OpenAPI.

Controllers must remain thin.

Do not expose raw MongoDB documents directly as API responses.

Use explicit response DTOs.

## 8. Tests

Add:

- Unit tests.
- Integration tests.
- CRUD tests.
- Validation tests.
- Error handling tests.
- Currency aggregation tests.

Run the full test suite and fix failures.
