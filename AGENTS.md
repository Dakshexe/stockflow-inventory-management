# Working on StockFlow

Before editing, read README.md, the current phase in docs/PROJECT_PLAN.md, docs/DEVELOPMENT_LOG.md and the relevant design, API, testing and interview notes. Inspect the source and Git status. Preserve existing working functionality and the user's local changes.

## Implementation rules

- Write handwritten application code in ES6+ JavaScript with ES modules. Use .jsx for React components, .js for server logic, utilities and supported configuration, and JSDoc for complex data or functions. Use Vite's React JavaScript template and shadcn/ui JavaScript mode. Document unavoidable generated tool files. Keep Node packages in module mode.
- Keep frontend and backend responsibilities separate. Validate untrusted input with Zod. Enforce roles on the server. Public registration always creates a viewer. Keep credentials, hashes, cookies and tokens out of logs, Git and public response fields.
- Every stock change, including opening stock, must have a movement in the same database transaction. Protect against concurrent negative balances. Preserve historical references.
- Use compatible stable dependencies, a reproducible lockfile, ESLint and Prettier. Run relevant tests, lint and production builds before declaring phase work complete. State the exact commands, results and anything that could not be verified. Preserve working checks and investigate failures.
- Do not deploy to a paid service or perform external destructive actions without explicit approval.

## Phase handoff

Before each phase, explain its scope, concepts and affected files. After each phase update PROJECT_PLAN, DEVELOPMENT_LOG, INTERVIEW_GUIDE and CHEAT_SHEET under docs, plus any affected reference documents. Record technical decisions, rationale, real problems, fixes, commands, results, remaining tasks and known limitations. Keep the interview guide synchronized with real source files, functions and behavior. Label proposals clearly and never invent test results or personal experience.

Explain the important code, provide manual verification steps, ask three technical questions and stop for the user's approval before starting the next phase.
