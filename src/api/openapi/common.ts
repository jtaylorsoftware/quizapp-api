import { ResponseConfig } from '@asteasolutions/zod-to-openapi'

import { z } from 'api/openapi/zod'
import { MAX_PAGE_LIMIT } from 'application/common/paging'

// ---- Versions ----

/**
 * The value for `version`: the one under the highest key not above it, as `versioned`
 * picks handler chains. `undefined` when no key applies, so the endpoint doesn't exist
 * in that version.
 */
export function forVersion<T>(
  version: number,
  values: Record<number, T>
): T | undefined {
  const key = Object.keys(values)
    .map(Number)
    .filter((v) => v <= version)
    .sort((a, b) => b - a)[0]
  return key === undefined ? undefined : values[key]
}

/** Prefixes an API path with the version's mount point. */
export const versionPath = (version: number, path: string) =>
  `/api/v${version}${path}`

// ---- Type checks ----

/** Whether `A` and `B` accept the same values and have the same keys. */
type Same<A, B> = [A] extends [B]
  ? [B] extends [A]
    ? [keyof A] extends [keyof B]
      ? [keyof B] extends [keyof A]
        ? true
        : false
      : false
    : false
  : false

/**
 * Returns a schema unchanged, and fails to compile unless the schema's output type is
 * `T`, so a response schema can't drift from its DTO:
 * `schemaFor<QuizResponse>()(z.object({ ... }))`.
 */
export function schemaFor<T>() {
  return <S extends z.ZodType>(
    schema: S,
    ..._mismatch: Same<z.output<S>, T> extends true
      ? []
      : ['Schema output does not match the DTO type']
  ) => schema
}

// ---- Shared schemas ----

export const Id = z
  .string()
  .openapi('Id', { description: 'An opaque identifier for some object.' })

export const DateTime = z.iso.datetime().openapi('DateTime', {
  description: 'An ISO-8601 date and time in UTC.',
})

export const ApiError = z
  .object({
    field: z.string().nullable().openapi({
      description:
        'The name of the field causing the error, or null for a general error.',
    }),
    index: z.int().optional().openapi({
      description:
        'If the field is an array, the index of the item with the error.',
    }),
    message: z.string().openapi({
      description: 'A message describing the error.',
    }),
    value: z.unknown().openapi({
      description:
        'The value that caused the error, or null for a general error or a value left out for security.',
    }),
    expected: z.unknown().optional().openapi({
      description: 'If applicable, the expected value for the field.',
    }),
  })
  .openapi('ApiError', {
    description: 'Detailed information about one error.',
  })

export const ErrorResponse = z
  .object({ errors: z.array(ApiError) })
  .openapi('ErrorResponse')

export const IdResponse = z
  .object({ id: Id })
  .openapi('IdResponse', { description: 'The id of a created resource.' })

export const TokenResponse = z
  .object({ token: z.string() })
  .openapi('TokenResponse', {
    description: 'An auth token, sent back in the x-auth-token header.',
  })

/** One page of `item`s. Check it against `Page<T>` where it's used. */
export const pageOf = <T extends z.ZodType>(item: T, items: string) =>
  z.object({
    items: z.array(item).openapi({
      description: `${items}, newest first. Empty if there are none or the page is past the end.`,
    }),
    total: z.int().openapi({
      description: `Total number of ${items.toLowerCase()} across all pages.`,
    }),
    page: z.int().openapi({ description: '1-based page number of this page.' }),
    limit: z.int().max(MAX_PAGE_LIMIT).openapi({
      description: 'Maximum items per page used for this request.',
    }),
  })

/**
 * A v3 response schema as v2 sends it: its `id` as `_id`, and its `createdAt`
 * (if it has one) as `date`.
 */
export const schemaV2 = <
  Shape extends { id: z.ZodType; createdAt?: z.ZodType },
>(
  schema: z.ZodObject<Shape>
) => {
  const { id: _id, createdAt, ...rest } = schema.shape
  return z.object({
    _id: Id,
    ...((createdAt === undefined ? {} : { date: createdAt }) as Shape extends {
      createdAt: infer C
    }
      ? { date: C }
      : {}),
    ...(rest as Omit<Shape, 'id' | 'createdAt'>),
  })
}

// ---- Request parts ----

export const BEARER_TOKEN = 'BearerToken'
export const authenticated = [{ [BEARER_TOKEN]: [] }]

export const idParams = z.object({ id: Id })

export const jsonBody = (schema: z.ZodType) => ({
  required: true,
  content: { 'application/json': { schema } },
})

// ---- Responses ----

export const json = (
  description: string,
  schema: z.ZodType
): ResponseConfig => ({
  description,
  content: { 'application/json': { schema } },
})

/**
 * An error as the API sends it, for examples. `index` is only for an item of an array in
 * v3 validation errors, and `expected` for some errors that compare a value with one the
 * request should have sent. Errors from `serializeError` always have `value` (null if
 * none); a few that v2 sends as the service made them (`withErrorsV2`) may leave it out.
 */
export interface ApiErrorExample {
  field: string | null
  index?: number
  message: string
  value?: unknown
  expected?: unknown
}

/** An error a service check sends without a field or value, such as a 403's or 404's. */
export const generalError = (message: string): ApiErrorExample => ({
  field: null,
  message,
  value: null,
})

/**
 * An error response with an example body. Every one gets an example, so Swagger UI
 * doesn't build one from the schema, which fills in every optional field (`index: 0`).
 */
export const errors = (
  description: string,
  example: ApiErrorExample[]
): ResponseConfig => ({
  description,
  content: {
    'application/json': { schema: ErrorResponse, example: { errors: example } },
  },
})

/**
 * An error response whose body depends on the case, one named example per case, for an
 * endpoint that sends different errors for the same status.
 */
export const errorCases = (
  description: string,
  cases: Record<string, { summary: string; errors: ApiErrorExample[] }>
): ResponseConfig => ({
  description,
  content: {
    'application/json': {
      schema: ErrorResponse,
      examples: Object.fromEntries(
        Object.entries(cases).map(([name, { summary, errors }]) => [
          name,
          { summary, value: { errors } },
        ])
      ),
    },
  },
})

export const empty = (description: string): ResponseConfig => ({
  description,
})

/**
 * Puts each name in backticks and joins them into a list ending in "or":
 * `['quiz', 'user']` gives "`quiz` or `user`".
 */
const orList = (names: string[]) => {
  const quoted = names.map((name) => `\`${name}\``)
  return quoted.length > 1
    ? `${quoted.slice(0, -1).join(', ')} or ${quoted.at(-1)}`
    : quoted[0]
}

/** Ids in a request that aren't checked until they're looked up. */
type CheckedIds = {
  /** The path's `{id}` */
  pathId?: boolean
  /** Query parameters that hold ids */
  queryIds?: string[]
}

/** Describes the ids that `ids` names, e.g. "the path id or the `quiz` query parameter". */
function describeIds({ pathId = false, queryIds = [] }: CheckedIds) {
  const parts = []
  if (pathId) {
    parts.push('the path id')
  }
  if (queryIds.length > 0) {
    parts.push(`the ${orList(queryIds)} query parameter`)
  }
  return parts.join(' or ')
}

/** The error v3 sends, with status 404, for an id that isn't a valid id. */
export const invalidIdError = generalError('Resource could not be found')

/**
 * 400. With `example`, for a request that fails validation (v3 reports every invalid
 * value, v2 the first problem of each field) and for the reasons in `also`. Before v3,
 * with `pathId` or `queryIds`, also for one of those ids that isn't a valid id, with no
 * body; v3 sends 404 for those (see {@link notFound}).
 */
export function badRequest(
  version: number,
  {
    pathId = false,
    queryIds = [],
    example,
    also,
  }: {
    pathId?: boolean
    queryIds?: string[]
    example?: ApiErrorExample[]
    also?: string
  } = {}
): ResponseConfig {
  const reasons = []
  if (version < 3 && pathId) {
    reasons.push('The path id is not a valid id; the response has no body.')
  }
  if (version < 3 && queryIds.length > 0) {
    reasons.push(
      `The ${orList(queryIds)} query parameter is not a valid id; the response has no body.`
    )
  }
  if (example) {
    reasons.push(
      version >= 3
        ? 'Values in the request are invalid. There is one error per invalid value; an error in an array item has its `index`.'
        : 'Values in the request are invalid. There is one error per invalid field, without an `index`.'
    )
  }
  if (also) {
    reasons.push(also)
  }
  const description = reasons.join(' ')
  return example ? errors(description, example) : empty(description)
}

export const unauthorized = empty('The auth token is missing or invalid.')

/** 401 for an endpoint that also sends it when the token's user no longer exists. */
export const unauthorizedOrDeleted = empty(
  "The auth token is missing or invalid, or the signed-in user's account no longer exists."
)

export const wrongRole = empty("The user's role may not use this endpoint.")

/**
 * 403 for `reason`, with `message` as the error. Unless the endpoint is open to every
 * role, also for a user whose role may not use it, with no body.
 */
export function forbidden(
  reason: string,
  message: string,
  { anyRole = false } = {}
) {
  return errors(
    anyRole ? reason : `${reason} Or, with no body: ${wrongRole.description}`,
    [generalError(message)]
  )
}

/**
 * 404, with `message` as the error, or with no body if there's none. From v3, with
 * `pathId` or `queryIds`, also for one of those ids that isn't a valid id.
 */
export function notFound(
  what: string,
  message?: string,
  { version = 2, ...ids }: CheckedIds & { version?: number } = {}
): ResponseConfig {
  const notFoundText = `The ${what} doesn't exist`
  if (message == null) {
    return empty(`${notFoundText}; the response has no body.`)
  }
  const invalidIds = version >= 3 ? describeIds(ids) : ''
  if (!invalidIds) {
    return errors(`${notFoundText}.`, [generalError(message)])
  }
  return errorCases(`${notFoundText}, or ${invalidIds} is not a valid id.`, {
    missing: { summary: notFoundText, errors: [generalError(message)] },
    invalidId: { summary: 'Not a valid id', errors: [invalidIdError] },
  })
}

/** v3's 404 for an endpoint that sends 404 only when the path id isn't a valid id. */
export const invalidPathId = errors('The path id is not a valid id.', [
  invalidIdError,
])

/** An invalid `format` query parameter, which several list endpoints check. */
export const formatError: ApiErrorExample = {
  field: 'format',
  message: 'Valid formats: listing, full',
  value: 'summary',
}

/** An invalid `limit` query parameter, which v3's paged lists check. */
export const limitError: ApiErrorExample = {
  field: 'limit',
  message: `Limit must be an integer from 1 to ${MAX_PAGE_LIMIT}.`,
  value: '500',
}
