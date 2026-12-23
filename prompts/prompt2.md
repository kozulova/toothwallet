# PROMPT 2 — TOOTHWALLET UI/UX DESIGN & FRONTEND BLUEPRINT

Act as a Senior Product Designer and Senior Frontend Engineer.

Design a polished, modern consumer-facing application called Toothwallet.

Read:

- CLAUDE.md
- docs/PRODUCT_BRIEF.md
- docs/REQUIREMENTS.md

Do not implement the complete frontend yet.

First define the design system, page structure, user flows and reusable components.

## 1. Product identity

Product: Toothwallet

Tagline:
"Your dental history. Your expenses. Your control."

The product is a personal dental history and expense tracking application.

Initial language: English.

Use the product name Toothwallet everywhere.

## 2. Visual direction

The application should feel like a premium personal finance product combined with a personal health record.

Design principles:

- Minimalist.
- Modern.
- Calm.
- Friendly.
- Trustworthy.
- Easy to navigate.
- Consumer-focused.

Use:

- Warm white background.
- Soft neutral gray surfaces.
- Dark charcoal typography.
- Muted teal or blue primary accent.
- Subtle green for positive financial states.
- Soft red for destructive actions and warnings.

Avoid:

- Hospital administration aesthetics.
- Generic admin dashboard templates.
- Heavy gradients.
- Neon colors.
- Excessive shadows.
- Overly decorative illustrations.
- Excessive card nesting.

Use a modern sans-serif font.

Use consistent spacing, typography and component sizing.

Use Tailwind CSS and shadcn/ui.

## 3. Application layout

Desktop:

- Left sidebar.
- Main content area.
- Optional contextual panels where useful.

Mobile:

- Compact top header.
- Bottom navigation.
- Full-width content.
- Mobile-friendly forms and dialogs.

Main navigation:

1. Overview
2. Dental History
3. Expenses
4. Clinics
5. Settings

Add a global "Add new" action:

- Add dental visit.
- Add expense.
- Add clinic.

Do not create authentication pages.

Assume a single local demo user.

## 4. Screen: Overview

Title: "Overview"

Subtitle:
"Your dental health, organized in one place."

### Summary cards

Card 1:
Total spent.

Show totals grouped by currency.

Example:
$2,450.00 USD
€320.00 EUR

Never combine currencies.

Card 2:
Dental visits.

Example:
12 visits.

Card 3:
Clinics.

Example:
3 clinics.

### Spending chart

Title: "Spending over time"

- Monthly bar chart.
- Currency filter.
- Clear chart labels.
- Exact amount in tooltips.
- Never combine currencies.

### Recent activity

Display:

- Date.
- Clinic.
- Treatment.
- Tooth number.
- Expense if available.

### Quick actions

- Add dental visit.
- Add expense.
- View history.

### Empty state

For a new user:

- Friendly welcome.
- Short explanation.
- Add first visit action.
- Add first expense action.

Do not show meaningless empty charts.

## 5. Screen: Dental History

Title: "Dental History"

Subtitle:
"Your complete treatment timeline."

Display visits newest first.

Each visit card:

- Date.
- Clinic.
- Dentist.
- Treatment summary.
- Treated teeth.
- Associated expenses.
- Attachment indicator.

Filters:

- Date range.
- Clinic.
- Treatment type.
- Tooth number.

Actions:

- Add visit.
- Edit visit.
- Delete visit.
- View details.

### Visit details page

Sections:

- Visit information.
- Treatments.
- Treated teeth.
- Expenses.
- Notes.
- Attachments.

Include edit and delete actions.

## 6. Screen: Add/Edit Visit

Create a well-organized form with these sections.

### Visit information

Fields:

- Visit date.
- Clinic.
- Dentist.
- Notes.

Clinic selection must support creating a new clinic.

### Treatments

Allow multiple treatments per visit.

Fields:

- Treatment type.
- Description.
- Tooth selection.

Treatment types:

- Consultation.
- Diagnostics.
- Cleaning.
- Filling.
- Root canal.
- Extraction.
- Crown.
- Implant.
- Orthodontics.
- Surgery.
- Other.

### Dental chart

Create a reusable interactive ToothChart component.

Requirements:

- FDI numbering system.
- Permanent teeth.
- Upper and lower jaws.
- Individual tooth selection.
- Multiple tooth selection.
- Clear selected state.
- Visible tooth numbers.
- Mobile-friendly interaction.

Do not use an inaccurate generic tooth diagram.

Ensure the chart correctly represents the permanent dentition.

### Attachments

Support:

- Images.
- X-rays.
- PDFs.
- Receipts.

Show selected file names and upload status.

Actions:

- Save visit.
- Cancel.

## 7. Screen: Expenses

Title: "Expenses"

Subtitle:
"Understand how much you spend on dental care."

### Summary

Show totals grouped by currency.

### Expense list

Desktop columns:

- Date.
- Category.
- Description.
- Clinic or visit.
- Amount.
- Currency.

Mobile:
Use responsive expense cards.

### Filters

- Date range.
- Currency.
- Category.
- Clinic.
- Linked visit.

### Categories

- Consultation.
- Diagnostics.
- Cleaning.
- Filling.
- Root canal.
- Extraction.
- Crown.
- Implant.
- Orthodontics.
- Surgery.
- Medication.
- Other.

### Add/Edit expense form

Fields:

- Amount.
- Currency.
- Payment date.
- Category.
- Description.
- Associated visit.
- Clinic.

Support multiple currencies.

Do not convert currencies automatically.

## 8. Screen: Clinics

Title: "Clinics"

Display user-created clinics.

Each clinic card:

- Name.
- Address.
- Phone.
- Number of visits.
- Spending grouped by currency.

Actions:

- Add.
- Edit.
- Delete.
- View visits.

## 9. Screen: Settings

Include:

- Preferred display currency.
- Date format.
- Theme preference.
- Export dental history.
- About Toothwallet.

Do not add login or account management.

Preferred display currency must not change stored expense currencies.

## 10. Global components

Create:

- AppLayout.
- Sidebar.
- MobileNavigation.
- PageHeader.
- SummaryCard.
- SpendingChart.
- ActivityList.
- VisitCard.
- ExpenseTable.
- ExpenseCard.
- ToothChart.
- VisitForm.
- ExpenseForm.
- ClinicForm.
- EmptyState.
- ConfirmDialog.
- AddNewMenu.

## 11. UX requirements

- Every screen must have a clear purpose.
- Main actions should be easy to find.
- Forms should be short and understandable.
- Important financial values should be visually prominent.
- Avoid unnecessary clicks.
- Support keyboard navigation.
- Ensure accessible contrast.
- Avoid horizontal scrolling on mobile.
- Provide loading, error and empty states.

## 12. Deliverables

Create:

- docs/UI_UX_SPEC.md
- docs/DESIGN_SYSTEM.md
- docs/USER_FLOWS.md

Include:

- Screen descriptions.
- Navigation map.
- Component inventory.
- Responsive behavior.
- Form validation behavior.
- Empty states.
- User interaction flows.

Create low-fidelity wireframes in Mermaid or Markdown where useful.

Do not generate image mockups as a substitute for functional UI specifications.

After finishing, summarize the proposed UX and wait for approval.

Never use the old product name Dental Wallet.
