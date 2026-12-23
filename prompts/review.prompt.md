# TOOTHWALLET — ENGINEERING REVIEW

Act as a Senior Full-Stack Engineer reviewing the work completed in the current stage.

Read CLAUDE.md and the relevant project documentation.

Review the implementation.

Check:

1. Does the implementation match the requirements?
2. Is the architecture consistent?
3. Are TypeScript types correct?
4. Is business logic duplicated?
5. Are there unnecessary abstractions?
6. Are MongoDB queries efficient?
7. Are monetary calculations decimal-safe?
8. Are currencies handled correctly?
9. Is error handling consistent?
10. Are tests meaningful?
11. Are loading and error states implemented?
12. Are there accessibility issues?

Run:

- TypeScript checks.
- ESLint.
- Tests.
- Build.

Fix issues that belong to the current stage.

Do not introduce unrelated features.

Do not silently change architectural decisions.

For every significant architectural concern:

- Explain the problem.
- Explain possible solutions.
- Explain the trade-offs.
- Recommend one approach.

At the end provide:

- What was implemented.
- What was tested.
- Test results.
- Known limitations.
- Technical debt.
- Recommended next step.

Explain important technical decisions in a way that helps a developer learn, not just copy generated code.
