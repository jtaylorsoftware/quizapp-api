/**
 * Response containing the id of a newly created resource.
 */
export interface IdResponse {
  id: string
}

/**
 * A response as v2 sends it: the same as `T`, but with its id named `_id`
 * instead of `id`, and its `createdAt` (if it has one) named `date`.
 */
export type ResponseV2<T extends { id: string }> = Omit<
  T,
  'id' | 'createdAt'
> & { _id: string } & (T extends { createdAt: string }
    ? { date: string }
    : unknown)

/**
 * Converts a response to the v2 format: renames its `id` to `_id`, and its
 * `createdAt` (if it has one) to `date`.
 */
export function toResponseV2<T extends { id: string; createdAt?: string }>(
  response: T
): ResponseV2<T> {
  const { id, createdAt, ...rest } = response
  return {
    _id: id,
    ...(createdAt !== undefined && { date: createdAt }),
    ...rest,
  } as ResponseV2<T>
}

/**
 * Response containing an auth token.
 */
export interface TokenResponse {
  token: string
}
