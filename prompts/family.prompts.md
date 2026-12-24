# Toothwallet — Family Management Implementation Prompts

## Prompt A — Update architecture and domain specification

```text
Update the existing Toothwallet architecture to support family management.

IMPORTANT PRODUCT REQUIREMENT:

Toothwallet is a family dental management application.

One authenticated user manages their entire family.

Family members do NOT have:
- User accounts
- Login credentials
- Google identities
- Authentication sessions

Only the family owner can authenticate and access the application.

A family consists of:
- One owner (authenticated User)
- One or more FamilyMember profiles

The owner must also have their own FamilyMember profile.

MVP DOMAIN RULES:

1. One User owns exactly one Family.
2. One Family has one owner.
3. One Family contains multiple FamilyMembers.
4. The owner has a FamilyMember profile with relationship = self.
5. Other supported relationships:
   - spouse
   - child
   - other
6. Date of birth is optional.
7. FamilyMember profiles cannot authenticate.
8. Removing a member means archiving, not deleting.
9. Archived members retain their historical dental records.
10. Ownership transfer and multiple managers are out of scope.

Update:
- Architecture documentation.
- Domain model.
- Entity relationship diagram.
- API specification.
- MongoDB schema design.
- Authorization rules.
- Acceptance criteria.

Do not modify unrelated functionality.

Wait for approval before implementation.
```

## Prompt B — Implement Family and FamilyMember modules

```text
Implement family management in the Toothwallet NestJS backend.

Technology:
- NestJS
- TypeScript
- MongoDB
- Mongoose
- class-validator

Create:

1. FamiliesModule
2. FamilyMembersModule

FAMILY SCHEMA

Fields:
- ownerUserId: ObjectId
- name: string
- timestamps

Requirements:
- Reference authenticated User.
- Unique index on ownerUserId.
- One family per user.

FAMILY MEMBER SCHEMA

Fields:
- familyId: ObjectId
- firstName: string
- lastName: string
- relationship: enum
- dateOfBirth: Date | undefined
- avatar: string | undefined
- isActive: boolean
- archivedAt: Date | undefined
- timestamps

Relationship enum:
- self
- spouse
- child
- other

Requirements:
- Reference Family.
- Index familyId.
- Validate relationship.
- Validate dateOfBirth if supplied.
- Validate non-empty firstName.
- Do not require date of birth.
- Archived members remain in MongoDB.
- Do not expose archived members in normal member listings.
- Prevent archiving the owner profile (relationship = self).

FAMILY INITIALIZATION

After successful Google authentication and user creation:

1. Ensure the user has a Family.
2. Create a Family if one doesn't exist.
3. Create the owner's FamilyMember profile.
4. Use relationship = self.
5. Initialize the default family name.
6. Make initialization safe against concurrent requests and retries.

The Google authentication endpoint should return the authenticated user and access token as before.

Family initialization must be idempotent.

Use a MongoDB transaction only if the local MongoDB topology supports it. Otherwise implement safe idempotent creation and recovery.

API:

GET /api/v1/families/me
PATCH /api/v1/families/me

GET /api/v1/families/me/members
POST /api/v1/families/me/members
GET /api/v1/families/me/members/:id
PATCH /api/v1/families/me/members/:id
DELETE /api/v1/families/me/members/:id

AUTHORIZATION:

- All family endpoints require a valid access JWT.
- Derive ownerUserId from the authenticated user.
- Never trust familyId from request body or query parameters.
- Resolve family through ownerUserId.
- Every member lookup must be scoped to the authenticated user's family.
- Return 404 for resources outside the owner's family.
- Never allow modification of another family's data.

Add DTO validation, service tests and integration tests.

Preserve existing authentication architecture.
```

## Prompt C — Family authorization and data isolation

```text
Implement and verify family-level authorization for Toothwallet.

The application has one authenticated family manager.

FamilyMembers are data profiles, NOT authenticated users.

Create reusable service-level authorization logic.

Requirements:

1. Resolve the authenticated user's family.
2. Scope all member queries to that family.
3. Scope all member updates to that family.
4. Scope archive operations to that family.
5. Never accept ownership identifiers from the frontend as authorization proof.
6. Prevent access to members belonging to another family.
7. Prevent access to archived members through normal endpoints.
8. Preserve archived member history.

Security test scenarios:

- User A cannot read User B's family.
- User A cannot update User B's family member.
- User A cannot archive User B's family member.
- User A cannot access another family's records by changing an ID.
- Unauthenticated users cannot access family endpoints.
- Archived members are excluded from active lists.
- The self profile cannot be archived.

Use service-level authorization rather than relying only on frontend route protection.

Document the authorization approach.
```

## Prompt D — React Family Management UI

```text
Implement family management in the existing Toothwallet React application.

Technology:
- React
- TypeScript
- Vite
- Existing component library and API client

Create a Family feature.

PAGES:

1. Family Overview
2. Add Family Member
3. Edit Family Member
4. Family Member Details

FAMILY OVERVIEW:

Display:
- Family name.
- Owner profile.
- All active family members.
- Relationship.
- Avatar or default avatar.
- Add family member action.

MEMBER FORM:

Fields:
- First name (required).
- Last name (optional).
- Relationship (required).
- Date of birth (optional).
- Avatar (optional; only if upload infrastructure already exists).

Relationship options:
- Spouse
- Child
- Other

The owner profile is created automatically and cannot be edited as another family member.

ACTIONS:

- Add member.
- Edit member.
- Archive member.
- Open member details.

UX REQUIREMENTS:

- Follow existing Toothwallet design system.
- Keep forms simple.
- Provide validation feedback.
- Show loading and empty states.
- Confirm before archiving.
- Clearly distinguish the account owner from other family members.
- Do not expose internal MongoDB IDs.
- Handle API errors gracefully.

DATA:

Use the existing API client.
Use GET /api/v1/families/me to retrieve family information.
Use the family members endpoints for CRUD operations.

Do not duplicate family state unnecessarily.
Follow existing React state management conventions.

TESTS:

- Family overview rendering.
- Add member.
- Edit member.
- Archive confirmation.
- API failure handling.
- Empty family state.
- Protected route behavior.
```

## Prompt E — Integrate dental records with family members

```text
Update Toothwallet dental domain to support multiple family members.

IMPORTANT:

Every dental record must belong to:
- A Family
- A FamilyMember

The authenticated user is the family manager.

The FamilyMember is the person receiving dental treatment.

Update existing dental entities, including:
- Dental treatments
- Dental expenses
- Dental appointments

Add references:

familyId: ObjectId
familyMemberId: ObjectId

Requirements:

1. Every record must reference a valid FamilyMember.
2. The FamilyMember must belong to the authenticated user's Family.
3. The backend must derive the Family from the authenticated user.
4. Never trust familyId from the frontend.
5. Validate familyMemberId before creating or updating records.
6. Prevent records from being assigned to another family's member.
7. Preserve historical records when a member is archived.
8. Prevent new records for archived members.

API design should support filtering by family member.

Examples:

GET /api/v1/expenses?memberId=...
GET /api/v1/treatments?memberId=...
GET /api/v1/appointments?memberId=...

Also support family-wide queries.

Update MongoDB indexes to support:
- Family + member.
- Family + treatment date.
- Family + expense date.

Do not introduce duplicate ownership logic in each feature.

Use reusable family authorization services.

Add integration tests proving that records cannot cross family boundaries.
```

## Prompt F — Family dashboard and expense aggregation

```text
Implement family-level dental expense aggregation.

The dashboard should display:

1. Total family dental expenses.
2. Expenses per family member.
3. Expenses for the current year.
4. Recent family dental activity.
5. Upcoming family appointments (if appointments are implemented).

Provide backend aggregation endpoints.

Requirements:

- All calculations are scoped to the authenticated user's family.
- Archived members' historical expenses remain included in historical totals.
- Allow filtering by date range.
- Allow filtering by family member.
- Use MongoDB aggregation pipelines where appropriate.
- Avoid loading all dental records into React for calculations.

Frontend:

Create a family dashboard with:
- Total family expenses.
- Member-level expense breakdown.
- Recent activity.
- Member filter.

Do not overcomplicate the MVP with advanced analytics.

Add tests for aggregation accuracy and family data isolation.
```

## Updated acceptance criteria

- [ ] Google account creates a User.
- [ ] Family is automatically created.
- [ ] Owner FamilyMember profile is automatically created.
- [ ] Owner can add spouse.
- [ ] Owner can add children.
- [ ] Owner can add other family members.
- [ ] Owner can edit profiles.
- [ ] Owner can archive profiles.
- [ ] Archived profiles retain dental history.
- [ ] Family members cannot log in.
- [ ] Dental treatments belong to family members.
- [ ] Dental expenses belong to family members.
- [ ] Appointments belong to family members.
- [ ] Family dashboard aggregates expenses.
- [ ] Cross-family access is rejected.
- [ ] Automated tests pass.

```

```
