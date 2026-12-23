# PROMPT 1 — TOOTHWALLET PRODUCT DEFINITION & ARCHITECTURE

Act as a Senior Product Engineer, Software Architect and Technical Product Manager.

We are building a new application from scratch called **Toothwallet**.

The project directory is empty.

Your first task is to define the product and design its technical architecture. Do not implement application code yet.

## 1. Product identity

Product name: Toothwallet

Tagline:

"Your dental history. Your expenses. Your control."

Product description:

Toothwallet is a personal dental history and expense tracking application.

It helps people:

- Keep a structured history of dental visits and treatments.
- Track dental expenses over time.
- Record which teeth were treated.
- Store receipts, X-rays, treatment plans and other documents.
- Track dental clinics and dentists.
- Understand how much they spend on dental care.
- Export their dental history.
- Connect personal AI agents to retrieve and add information through MCP.

The product belongs to the consumer personal health record and expense tracking category.

It is NOT:

- A dental clinic management system.
- A dental appointment booking platform.
- A medical diagnosis application.
- An AI treatment recommendation application.

## 2. Target audience

Initial target audience:

- Adults who want to organize their dental records.
- People who visit multiple dental clinics.
- People who want to track treatment costs.
- People who want to maintain their own dental history.

Initial market: international.

Initial application language: English.

Architecture should allow adding other languages later.

## 3. Core product functionality

### Dental history

Users can:

- Create, edit and delete dental visits.
- Set visit date.
- Select a clinic.
- Add dentist information.
- Add multiple treatments to one visit.
- Associate treatments with specific teeth.
- Add notes.
- Attach documents and images.

Use the FDI tooth numbering system for permanent teeth in the initial MVP.

### Expense tracking

Users can:

- Add expenses manually.
- Associate expenses with dental visits.
- Record expense date, amount, currency and category.
- Edit and delete expenses.
- Filter expenses.
- View expense statistics.

Each expense must have its own ISO 4217 currency code.

Never sum amounts from different currencies without explicit currency conversion.

The initial MVP must display financial totals separately by currency.

Use decimal-safe monetary calculations.

### Clinics

Users can:

- Create clinics.
- Edit clinics.
- Store clinic name, address and phone.
- Associate visits with clinics.

### Attachments

Users can upload:

- X-rays.
- Receipts.
- Treatment plans.
- PDFs.
- Images.

### Dashboard

Display:

- Total expenses grouped by currency.
- Number of dental visits.
- Number of clinics.
- Recent visits.
- Recent expenses.
- Monthly spending chart.

### PDF export

Allow exporting a structured dental history.

### MCP integration

Allow compatible personal AI agents to connect through a local MCP server during the initial learning phase.

Agents should be able to:

- Retrieve dental history.
- Retrieve expenses.
- Retrieve tooth history.
- Prepare new dental visit records.
- Prepare new expense records.
- Save records after explicit user confirmation.

Speech recognition is handled by the external AI agent, not by Toothwallet.

## 4. Initial development scope

This is a learning and portfolio MVP.

Do NOT implement:

- User registration.
- Login.
- Authentication.
- OAuth.
- Remote MCP authorization.
- Multi-user functionality.
- Family accounts.
- Payment processing.
- Clinic integrations.
- Appointment booking.
- AI diagnosis.
- AI X-ray analysis.

Assume a single local user.

Keep the architecture extendable so authentication and multi-user support can be introduced later without rewriting all business logic.

For the initial MCP implementation, use local STDIO transport.

Do not expose an unauthenticated MCP server to the public internet.

## 5. Technical stack

Frontend:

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
- PWA support.

Backend:

- Node.js.
- NestJS.
- TypeScript.
- REST API.
- Swagger/OpenAPI.
- Mongoose.

Database:

- MongoDB.
- Mongoose schemas.
- ObjectId references.
- Indexes.
- Schema validation.

AI integration:

- Separate MCP application.
- Official MCP TypeScript SDK.
- STDIO transport initially.
- Shared application services with the REST API.

Architecture:

- Monorepo.
- Modular monolith.
- Shared domain and application logic.
- No direct MongoDB access from MCP tool handlers.

## 6. Non-functional requirements

- Clean architecture.
- Type safety.
- Input validation.
- Consistent error handling.
- Structured logging.
- Automated tests.
- Responsive design.
- Maintainable code.
- Low infrastructure cost.
- Clear documentation.

Do not implement production security infrastructure that is not needed for the local single-user learning MVP.

However, avoid unsafe coding practices and keep business logic independent of the current single-user setup.

## 7. Your tasks

Create the following documentation:

docs/PRODUCT_BRIEF.md
docs/REQUIREMENTS.md
docs/ARCHITECTURE.md
docs/DATA_MODEL.md
docs/API_SPEC.md
docs/MCP_SPEC.md
docs/VOICE_AGENT_FLOW.md
docs/ROADMAP.md
docs/DECISIONS/

Create ADRs for:

- MongoDB and Mongoose.
- Modular monolith.
- MCP server architecture.
- Two-phase AI write workflow.
- Local single-user development mode.

Create root CLAUDE.md with development guidelines.

## 8. Architectural decisions

Evaluate:

- Which data should be embedded in MongoDB documents.
- Which entities should be separate collections.
- How visits and expenses should be associated.
- How attachments should be stored.
- How MCP and REST API should reuse application services.
- How to support multiple currencies.
- How to prepare the application for future authentication.

Avoid overengineering.

## 9. Expected result

Do not start implementing features.

Create complete, consistent documentation.

Review all documents for contradictions.

Explain:

- Proposed architecture.
- Main data model.
- Application modules.
- MCP tools.
- Main implementation risks.
- Suggested development order.

Stop after completing the documentation and wait for my approval before implementing code.

The official product name is Toothwallet. Never use Dental Wallet.
