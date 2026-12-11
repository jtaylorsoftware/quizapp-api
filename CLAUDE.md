# CLAUDE.md

QuizNow REST API: Express 5 + TypeScript + MongoDB (native driver, no ODM).

## Structure

`src/` is split into layers, each with a `common/` folder and one folder per feature (`quizzes/`, `results/`, `users/`):

| Path                     | Contents                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `src/start.ts`           | Entry point: HTTP server, `/healthcheck`, graceful shutdown                                                   |
| `src/bootstrap-app.ts`   | Composition root: opens the DB and wires everything up                                                        |
| `src/app.ts`             | Express app: global middleware, OpenAPI UI, `/api` router                                                     |
| `src/openapi.ts`         | Serves the `openapi/` documents through Swagger UI                                                            |
| `src/healthcheck.ts`     | Standalone probe for `/healthcheck` on port 8080; not used now                                                |
| `src/domain/`            | Immutable, database-agnostic quiz, result and user types, plus question and answer types                      |
| `src/application/`       | Services (`*-service.ts`), DTOs (`*/dto/`), service errors and `Page` types (`common/`)                       |
| `src/persistence/`       | MongoDB documents (`*-model.ts`), mappers, repositories, connection and index setup (`db.ts`)                 |
| `src/repositories/`      | Only `repository.ts`, the base `Repository` class and `IRepository`                                           |
| `src/api/`               | Routers and controllers per resource, `api-router.ts`, versioning and error format (`common/`), `middleware/` |
| `src/__tests__/helpers/` | Shared unit test helpers (`@test-helpers/*`)                                                                  |
| `e2e/`                   | End-to-end tests in `v2/`, `v3/`; version-independent ones at top                                             |
| `openapi/`               | Hand-written OpenAPI documents, one per API version                                                           |
| `scripts/`               | Seed script                                                                                                   |
| `infra/`                 | Separate AWS CDK package                                                                                      |

Inner layers shouldn't import outer ones: `domain/` imports nothing else, `application/` only `domain/`, and `persistence/` and `api/` import `application/` and `domain/`. Some imports still break this: the `I*Repository` interfaces are declared in `persistence/` next to their implementations, `UserRole` is in `persistence/users/user-model.ts`, and some services import from `api/middleware/`.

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

- Repository interfaces take and return the `domain/` types: interfaces with `readonly` fields and arrays, built as object literals. Their ids are typed `IdType` (`domain/common/entity-id.ts`, an alias for `string`) and named `id` rather than `_id`. `id` and `date` are optional on the domain types because the persistence layer assigns them; repositories return `Saved<T>` (`domain/common/saved.ts`), which guarantees both, so code that needs them (DTO converters, for example) takes `Saved<T>`. Only the MongoDB implementations deal with `ObjectId`s and the `*-model.ts` documents: each extends `Repository` (`repositories/repository.ts`), which implements `insert`, `findById`, `delete` and `update` using an `IMapper` (`persistence/common/mapper.ts`, implemented in `persistence/*/*-mapper.ts`) to convert between domain objects and documents. An `I*Repository` interface declares only the methods callers may use, so `update` is exposed only by `IQuizRepository`. Response DTOs also use `id`; v2 handlers convert them with `withIdV2` (`application/common/dto.ts`) so v2 responses keep `_id`.
- Services depend on the `I*Repository` interfaces, return DTOs (`application/*/dto/`), and throw the errors in `application/common/errors.ts` instead of building responses. `api/middleware/error-handler.ts` maps those errors to status codes. Controllers mostly just choose a status code.
- Controller methods are arrow-function properties so routes can pass them unbound.
- **API versioning**: `versioned({ 2: [...], 3: [...] })` in `api/common/versioning.ts` picks a handler chain by API version, and each chain also serves later versions until a newer key replaces it. Unsuffixed handlers and DTOs are current. A `V<n>` suffix (e.g. `getQuizV2`, `QuizResponseV2`) marks a legacy one that serves version n and earlier. When a change breaks an endpoint, rename its current handler/DTO to `V<last version it served>`, give the new behavior the unsuffixed name, and add e2e tests under `e2e/v<n>/`.
- **OpenAPI**: `openapi/openapi-v2.yaml` and `openapi-v3.yaml` are written by hand. Update them when the API changes.

## Tests

- Service tests use `@test-helpers/repo-mocks` and the factories in `@test-helpers/factories`. Repository tests use `mongodb-memory-server` (`@test-helpers/mongo-memory`), so they don't need a running database.
- E2E tests use the fixtures in `e2e/data.ts`.

## Infra

`infra/` is a separate AWS CDK package with its own `package.json` and jest config. Deployment is described in `infra/README.md`.
