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
| `src/api/`               | Routers and controllers per resource, `api-router.ts`, versioning and error format (`common/`), `middleware/`                                                                       |
| `src/__tests__/helpers/` | Shared unit test helpers (`@test-helpers/*`)                                                                                                                                        |
| `e2e/`                   | End-to-end tests in `v2/`, `v3/`; version-independent ones at top                                                                                                                   |
| `openapi/`               | Hand-written OpenAPI documents, one per API version                                                                                                                                 |
| `scripts/`               | Seed script                                                                                                                                                                         |
| `infra/`                 | Separate AWS CDK package                                                                                                                                                            |

Inner layers don't import outer ones: `domain/` imports nothing else, `application/` only `domain/`, and `persistence/` and `api/` import `application/` and `domain/` but not each other. Put a type or function shared by two layers in the innermost one that uses it.

## Commands

- `npm test` runs unit tests in **watch mode** (`--watchAll`). For a single run, or one file:
  `npx jest --config=unit.jest.config.ts src/application/quizzes/quiz-service.test.ts` (add `-t '<name>'` to filter by test name)
- `npm run test:e2e` runs the e2e suites in `e2e/` against a real MongoDB at `DB_URL` (loaded from `.env`). The suites drop the `users`, `quizzes` and `results` collections when they finish. To run them in Docker as CI does: `docker compose -f docker-compose.test.yaml up --build --abort-on-container-exit --exit-code-from api`
- `npm run dev` compiles with `tsconfig.json` into `build/src/` and runs it under nodemon. (Run `npx tsc` again to pick up changes.)
- `npm run build` compiles with `build.tsconfig.json` (`src/` only, no tests) straight into `build/`, which `npm start` and the prod Docker image run with `NODE_PATH=build`. The two layouts differ, so dev and prod use different `NODE_PATH`s.
- `npm run seed` empties the `users`, `quizzes` and `results` collections at `DB_URL`, then loads fixed test data (every user's password is `password`). It refuses to run when `NODE_ENV=production`.
- Type check: `npx tsc --noEmit`. Format: `npm run format`.

Runtime env vars: `DB_URL`, `JWT_SECRET` (both required), plus `PORT` (default 8080), `NODE_ENV`, and `ALLOWED_ORIGIN` (the CORS origin in production). `.env` is only loaded outside production.

## Module resolution

Imports are bare paths rooted at `src`, e.g. `import QuizService from 'application/quizzes/quiz-service'`, not `../quizzes/quiz-service` or `@/...`. At runtime this depends on `NODE_PATH`, set in the npm scripts and the Dockerfile. Test helpers are imported as `@test-helpers/*` (`src/__tests__/helpers/`).

## Conventions

- Repository interfaces take and return the `domain/` types: interfaces with `readonly` fields and arrays, built as object literals. Their ids are typed `IdType` (`domain/common/entity-id.ts`, an alias for `string`) and named `id` rather than `_id`. `id` and `date` are optional on the domain types because the persistence layer assigns them; repositories return `Saved<T>` (`domain/common/saved.ts`), which guarantees both, so code that needs them (DTO converters, for example) takes `Saved<T>`. Only the MongoDB implementations (`persistence/*/`) deal with `ObjectId`s and the `*-model.ts` documents, using an `IMapper` (`persistence/common/mapper.ts`, implemented in `persistence/*/*-mapper.ts`) to convert between domain objects and documents. There is no base repository class: each repository implements its own `insert`, `findById` and so on, and the duplication is deliberate. The `I*Repository` interfaces live in `domain/*/*-repository.ts` (`IRepository` in `domain/common/repository.ts`); each declares only the methods callers may use, so `update` is exposed only by `IQuizRepository`.
- **Repositories vs. query services**: repositories serve domain operations (commands and the lookups their checks need): insert, update, delete and finds. They always return whole domain entities (`Saved<T>`, including from `insert`), never single fields or lists of them; delete-many methods may return a count. Anything for a response goes in a query service instead: pages, unpaged lists, lookups joined across collections (usernames, result counts, quiz titles) and lists of ids. The `I*QueryService` interfaces live in `application/*/*-query-service.ts` and return the v3 response DTOs (`application/*/dto/`); the MongoDB implementations are `persistence/*/*-query-service.ts`, which use `$lookup` aggregations (`persistence/common/lookup.ts`, MongoDB 5.0+) and `findPage` (`persistence/common/paging.ts`). Query services don't check permissions. Controllers call them directly when the only check is comparing the request user's id with ids in the request or the response (owner checks, "is this my result"); they throw the `application/common/errors.ts` errors for those, like services do. A read whose check needs a repository lookup (loading the quiz to check its owner or who may view it) goes through a service, which calls the query service after checking; services don't have methods that only pass a call on to a query service. They throw `ServiceInvariantError` when a document references one that doesn't exist. Response DTOs also use `id`; v2 handlers convert them with `withIdV2` (`application/common/dto.ts`) so v2 responses keep `_id`.
- Services depend on the `I*Repository` and `I*QueryService` interfaces, return DTOs (`application/*/dto/`), and throw the errors in `application/common/errors.ts` instead of building responses. Repositories throw `InvalidIdError` (`domain/common/errors.ts`) for ids that aren't valid. `api/middleware/error-handler.ts` maps those errors to status codes. Apart from those reads, controllers mostly just choose a status code.
- Validators in `api/middleware/validation/` take request input as `RequestBody<T>` (`request-body.ts`: every field optional and writable), not as a domain type, and write defaults into it: a question or answer with no `type` gets `'MultipleChoice'`. Services count on that instead of filling in defaults, and never change domain objects in place: build a new object instead.
- Controller methods are arrow-function properties so routes can pass them unbound.
- **API versioning**: `versioned({ 2: [...], 3: [...] })` in `api/common/versioning.ts` picks a handler chain by API version, and each chain also serves later versions until a newer key replaces it. Unsuffixed handlers and DTOs are current. A `V<n>` suffix (e.g. `getQuizV2`, `QuizResponseV2`) marks a legacy one that serves version n and earlier. When a change breaks an endpoint, rename its current handler/DTO to `V<last version it served>`, give the new behavior the unsuffixed name, and add e2e tests under `e2e/v<n>/`.
- **OpenAPI**: `openapi/openapi-v2.yaml` and `openapi-v3.yaml` are written by hand. Update them when the API changes.

## Tests

- Service tests use `@test-helpers/repo-mocks`, `@test-helpers/query-mocks` (which also has `pageOf`) and the factories in `@test-helpers/factories`; build DTO fixtures with the `to*Response` converters. Repository and query service tests use `mongodb-memory-server` (`@test-helpers/mongo-memory`), so they don't need a running database, but they do bind a local port.
- E2E tests use the fixtures in `e2e/data.ts`. Controllers have no unit tests, so the e2e tests cover the permission checks they make.

## Infra

`infra/` is a separate AWS CDK package with its own `package.json` and jest config. Deployment is described in `infra/README.md`.
