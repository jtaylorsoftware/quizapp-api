/**
 * Response containing the id of a newly created resource.
 */
export interface IdResponse {
  id: string
}

/**
 * A response as v2 sends it: the same as `T`, but with its id named `_id`
 * instead of `id`.
 */
export type WithIdV2<T extends { id: string }> = Omit<T, 'id'> & {
  _id: string
}

/**
 * Renames a response's `id` to `_id`, for v2.
 */
export function withIdV2<T extends { id: string }>(response: T): WithIdV2<T> {
  const { id, ...rest } = response
  return { _id: id, ...rest }
}

/**
 * Response containing an auth token.
 */
export interface TokenResponse {
  token: string
}
