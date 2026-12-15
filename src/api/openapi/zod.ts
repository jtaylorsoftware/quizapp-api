import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi'
import { z } from 'zod'

// Adds `.openapi()` to zod schemas, which the OpenAPI modules use to name components
// and describe fields. Only they import this module, so the running API never loads it.
extendZodWithOpenApi(z)

export { z }

type OpenApiMethod = z.ZodType['openapi']
type Metadata = Parameters<OpenApiMethod>[1]
type Options = Parameters<OpenApiMethod>[2]

// Both overloads: `Parameters` alone gives only the last, which takes a name
type OpenApiArgs =
  | [metadata: NonNullable<Metadata>, options?: Options]
  | Parameters<OpenApiMethod>

/**
 * `schema.openapi(...args)`, for schemas from outside `api/openapi/`. zod copies methods
 * onto a schema when it is built, so one built before this module ran, such as a request
 * schema, has no `.openapi`; the method on the prototype still works on it.
 */
export function openapi<T extends z.ZodType>(
  schema: T,
  ...args: OpenApiArgs
): T {
  return (z.ZodType.prototype.openapi as (...a: OpenApiArgs) => T).apply(
    schema,
    args
  )
}
