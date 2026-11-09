# Architecture

## Request flow

`HTTP route -> authentication -> authorization -> validation -> controller -> application service -> Prisma`

- Routes define transport concerns and middleware order.
- Controllers translate HTTP requests and responses only.
- Application services own cross-entity rules and transaction boundaries.
- Prisma is the persistence adapter; domain rules must not live in route handlers.

The codebase is being migrated incrementally to this structure. `BoardService` and
`TaskIntegrityService` are the reference implementations for new features.

## Security invariants

- Project authorization is derived from the persisted resource, never from a
  client-supplied `projectId` when a resource id is present.
- A task's sprint, board, column and assignee must belong to the same project.
- Tasks are detached from board columns before a board is deleted.
- A column containing tasks cannot be removed implicitly.
- Activity authorship comes from the authenticated principal.

## Transaction boundaries

- Board structure changes and board deletion are atomic.
- Sprint completion and unfinished-task reassignment are atomic.
- Multi-row consistency rules belong in services and use Prisma transactions.

## Scaling direction

- PostgreSQL is the production target; SQLite remains suitable for local demos.
- List endpoints must be paginated and backed by indexes matching their filters.
- Application instances remain stateless; authentication state is persisted.
- CPU-heavy jobs and notifications should move to a queue when introduced.

## Known migration work

- Move remaining controller-owned business logic into application services.
- Add schema validation to the remaining list filters and path parameters.
- Upgrade Prisma after validating the next major-version migration.
