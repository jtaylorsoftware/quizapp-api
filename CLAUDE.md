# CLAUDE.md

QuizNow REST API: Express 5 + TypeScript + MongoDB (native driver, no ODM).

## Structure

`src/` is split into layers, each with a `common/` folder and one folder per feature (`quizzes/`, `results/`, `users/`):

| Path                     | Contents                                                                                                                                                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/start.ts`           | Entry point: HTTP server, `/healthcheck`, graceful shutdown                                                                                                                         |
| `src/bootstrap-app.ts`   | Composition root: opens the DB and wires everything up                                                                                                                              |
| `src/app.ts`             | Express app: global middleware, OpenAPI UI, `/api` router                                                                                                                           |
| `src/openapi.ts`         | Serves the `openapi/` documents through Swagger UI                                                                                                                                  |
| `src/healthcheck.ts`     | Standalone probe for `/healthcheck` on port 8080; not used now                                                                                                                      |
| `src/domain/`            | Immutable, database-agnostic types and `I*Repository` interfaces                                                                                                                    |
| `src/application/`       | Services (`*-service.ts`), `I*QueryService` interfaces (`*-query-service.ts`), DTOs (`*/dto/`), `Page` types and page limits, service errors and the JWT `Payload` type (`common/`) |
| `src/persistence/`       | MongoDB documents (`*-model.ts`), mappers, repositories, query services, paging and `$lookup` helpers, connection and index setup (`db.ts`)                                         |
| `src/api/`               | Routers and controllers per resource, `api-router.ts`, versioning and error format (`common/`), `middleware/`, OpenAPI definitions (`openapi/`)                                     |
| `src/__tests__/helpers/` | Shared unit test helpers (`@test-helpers/*`)                                                                                                                                        |
| `e2e/`                   | End-to-end tests in `v2/`, `v3/`; version-independent ones at top                                                                                                                   |
| `openapi/`               | OpenAPI documents, one per API version, generated from `src/api/openapi/` by `npm run openapi`                                                                                      |
| `scripts/`               | Seed script, OpenAPI generator                                                                                                                                                      |
| `infra/`                 | Separate AWS CDK package                                                                                                                                                            |

Inner layers don't import outer ones: `domain/` imports nothing else, `application/` only `domain/`, and `persistence/` and `api/` import `application/` and `domain/` but not each other. Put a type or function shared by two layers in the innermost one that uses it.

## Commands

- `npm test` runs unit tests in **watch mode** (`--watchAll`). For a single run, or one file:
  `npx jest --config=unit.jest.config.ts src/application/quizzes/quiz-service.test.ts` (add `-t '<name>'` to filter by test name)
- `npm run test:e2e` runs the e2e suites in `e2e/` against a real MongoDB at `DB_URL` (loaded from `.env`). The suites drop the `users`, `quizzes` and `results` collections when they finish. To run them in Docker as CI does: `docker compose -f docker-compose.test.yaml up --build --abort-on-container-exit --exit-code-from api`
- `npm run dev` compiles with `tsconfig.json` into `build/src/` and runs it under nodemon. (Run `npx tsc` again to pick up changes.)
- `npm run build` compiles with `build.tsconfig.json` (`src/` only, no tests) straight into `build/`, which `npm start` and the prod Docker image run with `NODE_PATH=build`. The two layouts differ, so dev and prod use different `NODE_PATH`s.
- `npm run seed` empties the `users`, `quizzes` and `results` collections at `DB_URL`, then loads fixed test data (every user's password is `password`). It refuses to run when `NODE_ENV=production`.
- `npm run openapi` regenerates `openapi/openapi-v<n>.yaml` for each supported version. A unit test (`src/api/openapi/document.test.ts`) fails while the files are out of date.
- Type check: `npx tsc --noEmit`. Format: `npm run format`.

Runtime env vars: `DB_URL`, `JWT_SECRET` (both required), plus `PORT` (default 8080), `NODE_ENV`, and `ALLOWED_ORIGIN` (the CORS origin in production). `.env` is only loaded outside production.

## Module resolution

Imports are bare paths rooted at `src`, e.g. `import QuizService from 'application/quizzes/quiz-service'`, not `../quizzes/quiz-service` or `@/...`. At runtime this depends on `NODE_PATH`, set in the npm scripts and the Dockerfile. Test helpers are imported as `@test-helpers/*` (`src/__tests__/helpers/`).

## Conventions

### Domain types

- Domain types are interfaces with `readonly` fields and arrays, built as object literals.
- Ids are typed `IdType` (`domain/common/entity-id.ts`, an alias for `string`) and named `id`, not `_id`.
- `id`, `createdAt` and (on users and quizzes) `updatedAt` are optional, because the persistence layer assigns them. Code that needs them, such as DTO converters, takes `Saved<T>` (`domain/common/saved.ts`), which guarantees them.
- Timestamps are `Date`s. Response DTOs send the creation time as an ISO string named `createdAt`; v2 sends it as `date`.
- Never change a domain object in place: build a new one.

### Repositories

- Repositories serve domain operations: insert, update, delete, and the finds those operations' checks need.
- They take and return domain types, and always return whole entities (`Saved<T>`, including from `insert`), never single fields or lists of them. Delete-many methods may return a count.
- Interfaces live in `domain/*/*-repository.ts` (`IRepository` in `domain/common/repository.ts`). Each declares only the methods callers use, so only `IQuizRepository` has `update`.
- Only the MongoDB implementations (`persistence/*/`) touch `ObjectId`s and the `*-model.ts` documents. They convert with an `IMapper` (`persistence/common/mapper.ts`, implemented in `persistence/*/*-mapper.ts`).
- Repositories set `updatedAt` on every update.
- There is no base repository class: each implements its own `insert`, `findById` and so on. The duplication is deliberate.
- Repositories throw `InvalidIdError` (`domain/common/errors.ts`) for ids that aren't valid. `error-handler.ts` sends 404 for it in v3 and an empty 400 in v2; nothing else checks the id format.

### Query services

- Anything built for a response goes in a query service: pages, unpaged lists, joins across collections (usernames, result counts, quiz titles) and lists of ids.
- Interfaces live in `application/*/*-query-service.ts` and return the v3 response DTOs (`application/*/dto/`). The MongoDB implementations are `persistence/*/*-query-service.ts`, built on `$lookup` (`persistence/common/lookup.ts`) and `findPage` (`persistence/common/paging.ts`).
- Query services don't check permissions.

### Services and controllers

- Services depend on the `I*Repository` and `I*QueryService` interfaces, return DTOs, and throw the errors in `application/common/errors.ts` instead of building responses. `api/middleware/error-handler.ts` maps those errors to status codes.
- Services throw `ServiceInvariantError` when a document references one that doesn't exist.
- A controller may call a query service directly when the only check compares the request user's id with ids in the request or response (owner checks, "is this my result"). It throws the `application/common/errors.ts` errors for those checks, as services do.
- A read whose check needs a repository lookup (loading the quiz to check who may view it) goes through a service, which checks first and then calls the query service.
- Services don't have methods that only pass a call on to a query service.
- Apart from those reads, controllers mostly just choose a status code.
- Controller methods are arrow-function properties so routes can pass them unbound.

### Validation

- Each route validates with one `validateRequest({ body, query })` middleware (`api/middleware/validation/validate-request.ts`) built from zod schemas. It responds 400 with every error or calls `next`, and never changes `req`: controllers read `req.body` as sent and read query values through `getFormat`, `getPageOptions` or the route's query schema's `parse`. A schema may be a function of the request; the edit bodies use one to compare the body's quiz id with `req.params.id`.
- Request schemas are `z.object`s whose keys are in the order errors are reported. Body schemas check their DTO's keys with `satisfies Record<keyof DTO, z.ZodType>`. Unknown keys are stripped from the parsed output, not rejected.
- Each field gets its messages from `error` params. zod reports every failing check, so `toValidationErrors` keeps the first issue per path: one error per value. An issue under an array item is reported against the array with the item's `index`.
- Use zod built-ins (`z.int()`, `z.iso.datetime()`, `z.email()`, `z.enum`, `z.literal`) instead of hand-written type guards. Type-dependent fields use `z.discriminatedUnion('type', [...])`; cross-field rules use `.refine` with `path` and, when it must run despite other errors, `when`.
- Schemas set defaults only for HTTP mechanics (`page`, `limit`, `format`). Domain fields get no defaults in a schema; services keep theirs.
- v2 arrays report only their first problem, without an index: wrap the schema in `firstIssueOnly` (`shared.ts`). v3 reports every problem.

### API versioning

- `versioned({ 2: [...], 3: [...] })` (`api/common/versioning.ts`) picks a handler chain by API version. Each chain also serves later versions until a newer key replaces it; a `null` chain (`3: null`) removes the endpoint from that version on.
- Unsuffixed handlers and DTOs are current. A `V<n>` suffix (`getQuizV2`, `QuizResponseV2`) marks a legacy one serving version n and earlier.
- When a change breaks an endpoint: rename its current handler/DTO to `V<last version it served>`, give the new behavior the unsuffixed name, and add e2e tests under `e2e/v<n>/`.
- Response DTOs use `id`. v2 handlers convert them with `toResponseV2` (`application/common/dto.ts`) so v2 responses keep `_id` and `date` (for `createdAt`).
- Where a current handler's errors would change a v2 status or body, the v2 handler wraps it with `withErrorsV2` (`api/common/errors-v2.ts`), which sends the listed errors as v2 did.
- The OpenAPI documents are defined in `src/api/openapi/` with `@asteasolutions/zod-to-openapi`, one module per resource. Each registers its paths for a version, using the routes' request schemas and `forVersion` (picks per version as `versioned` does). When the API changes, update these modules and run `npm run openapi`.
- Response bodies are described by zod schemas in those modules, wrapped in `schemaFor<Dto>()(...)` so they fail to compile if they drift from their DTO. v2 variants are built with `schemaV2` from `api/openapi/common`.
- Every error response gets an example taken from what the server really sends (`errors`, `badRequest`, `forbidden` and `notFound` in `api/openapi/common` require one; `errorCases` takes one per case when the same status sends different errors). Without one, Swagger UI builds an example from the schema with every optional field filled in, including `index`. Only v3 validation errors in array items have an `index`.
- Import `z` from `api/openapi/zod` there; it adds `.openapi()`. Name a schema from outside `api/openapi/` (a request schema) with `openapi(schema, 'Name')`: zod copies methods onto a schema when it's built, so one built before the extension has no `.openapi`.
- The documents show the schema a value is checked against, so keep schemas readable to the generator: a check that must hide its inner schema's issues (as `firstIssueOnly` does) is a `z.preprocess` into it, not `z.unknown().superRefine`. Regexes can't use flags; the generator appends them to the `pattern`.

## Tests

- Service tests use `@test-helpers/repo-mocks`, `@test-helpers/query-mocks` (which also has `pageOf`) and the factories in `@test-helpers/factories`; build DTO fixtures with the `to*Response` converters. Repository and query service tests use `mongodb-memory-server` (`@test-helpers/mongo-memory`), so they don't need a running database, but they do bind a local port.
- E2E tests use the fixtures in `e2e/data.ts`. Controllers have no unit tests, so the e2e tests cover the permission checks they make.

## Infra

`infra/` is a separate AWS CDK package with its own `package.json` and jest config. Deployment is described in `infra/README.md`.
