# Architecture

## Module boundaries

The Express API is deployed as a modular monolith. Feature code lives in
`src/modules`: auth, projects, members, boards, columns, tasks, sprints,
activity, and wiki. Each module groups its routes, request schemas, controllers,
services, and any feature-specific project scope resolvers or tests.

`src/routes/index.ts` registers the modules on one Express router. Public auth
routes are registered before the shared authentication middleware. Request
validation primitives, permission middleware, and database configuration
remain shared across features.

Cross-module workflows call the owning module's operation when they need
shared behavior. For example, task, sprint, and membership writes call the
activity module with the current Prisma transaction.

## Request flow

`HTTP route -> authentication, validation, and authorization -> controller -> application service -> Prisma`

- Routes define middleware order. Validate input before authorization when the project scope comes from that input.
- Controllers handle HTTP translation and delegate persistence and workflows to services.
- Application services own cross-entity rules and transaction boundaries.
- Prisma is the persistence adapter; domain rules must not live in route handlers.

Services own persistence, scoped queries, and write workflows. They use Prisma transactions for operations that need atomicity.

## Security invariants

- Project authorization is derived from the persisted resource, never from a
  client-supplied `projectId` when a resource id is present.
- A task's sprint, board, column and assignee must belong to the same project.
- Tasks are detached from board columns before a board is deleted.
- A column containing tasks cannot be removed implicitly.
- Activity authorship comes from the authenticated principal. Sprint changes, membership writes, and primary task writes share a transaction
  with their activity entries.
- The activity feed supports project-level edits and deletion. A compliance audit trail requires a separately retained log.
- The application Prisma client excludes password hashes by default, including
  from nested user relations. Only login explicitly selects the password hash.
- Refresh token rotation claims a valid token once before creating its replacement.

## Transaction boundaries

- Board structure changes and board deletion are atomic.
- Sprint completion and unfinished-task reassignment are atomic.
- Multi-row consistency rules belong in services and use Prisma transactions.

## Scaling direction

- SQLite supports local use. PostgreSQL has a separate migration history for deployments with multiple API processes.
- Paginated reads use capped page sizes. Some legacy list responses still return
  arrays; changing those contracts requires coordinating with the frontend.
- PostgreSQL replicas share persistent sessions and atomic rate limit counters. Development defaults to in-memory rate limits.
- Per-project writes that change task order, membership, board structure or active sprints lock the project row before reading related state. A partial unique index enforces one active sprint per project.
- CPU-heavy jobs and notifications should move to a queue when introduced.

## Verification

CI builds and tests against SQLite and PostgreSQL. The integration suite starts two API processes and checks shared rate limits, unique task keys, the active sprint constraint, and a bounded concurrent read workload.
