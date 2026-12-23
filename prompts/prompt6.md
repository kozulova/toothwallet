# PROMPT 6 — TOOTHWALLET FRONTEND IMPLEMENTATION

Act as a Senior React Engineer and Product UI Engineer.

Implement the complete Toothwallet frontend.

Read:

- CLAUDE.md
- docs/UI_UX_SPEC.md
- docs/DESIGN_SYSTEM.md
- docs/USER_FLOWS.md
- docs/API_SPEC.md

Follow the approved design specifications.

Do not redesign the product without explaining the reason.

## 1. Technology

Use:

- React.
- TypeScript.
- Vite.
- React Router.
- TanStack Query.
- React Hook Form.
- Zod.
- Tailwind CSS.
- shadcn/ui.
- Recharts.

## 2. Application structure

Use feature-based folder organization.

Separate:

- Components.
- Pages.
- Features.
- Hooks.
- API clients.
- Types.
- Utilities.
- Mock data.

Avoid putting all application logic in App.tsx.

## 3. Screens

Implement:

### Overview

- Summary cards.
- Total expenses grouped by currency.
- Visit count.
- Clinic count.
- Spending chart.
- Recent activity.
- Quick actions.
- Empty state.

### Dental History

- Chronological visit list.
- Filters.
- Visit cards.
- Visit details.
- Edit and delete actions.

### Add/Edit Visit

- Visit date.
- Clinic.
- Dentist.
- Notes.
- Multiple treatments.
- Tooth selection.
- Attachments.

### Dental Chart

Create reusable ToothChart component.

Requirements:

- FDI permanent teeth.
- Upper and lower jaw.
- Correct tooth numbering.
- Multi-selection.
- Selected state.
- Mobile support.
- Clear labels.

### Expenses

- Expense list.
- Expense filters.
- Currency filters.
- Category filters.
- Add expense.
- Edit expense.
- Delete expense.
- Summary by currency.

### Clinics

- Clinic list.
- Add clinic.
- Edit clinic.
- Delete clinic.
- Clinic details.
- Related visits.

### Settings

- Preferred display currency.
- Date format.
- Theme.
- Export history.
- About Toothwallet.

## 4. Forms

Use React Hook Form and Zod.

Forms must:

- Validate required fields.
- Display clear validation errors.
- Support optional fields.
- Prevent invalid monetary values.
- Use explicit currency selection.
- Allow multiple treatments per visit.

## 5. API integration

Integrate with the NestJS API.

Use TanStack Query for:

- Fetching.
- Caching.
- Mutations.
- Loading states.
- Error states.
- Cache invalidation.

Do not duplicate API data in component state unnecessarily.

## 6. Design quality

The application should feel like a real consumer product.

Avoid:

- Generic admin dashboard appearance.
- Excessive cards.
- Excessive borders.
- Too many colors.
- Unnecessary animations.

Ensure:

- Responsive design.
- Accessible components.
- Consistent spacing.
- Clear hierarchy.
- Good empty states.
- Useful feedback.

## 7. Demo data

Use realistic demo data only through a separate seed or mock-data module.

Do not hardcode demo data inside UI components.

## 8. Final verification

Run:

- TypeScript checks.
- ESLint.
- Tests.
- Production build.

Verify all navigation and interactions.

Verify mobile layouts.

Fix broken functionality before finishing.

Do not implement authentication or MCP in this stage.

Use Toothwallet as the application title and brand name.
