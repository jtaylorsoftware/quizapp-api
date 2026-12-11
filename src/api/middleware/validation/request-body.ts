/**
 * Part of a request body as it arrives, before validation: any property may be missing,
 * and validators may write defaults into it. Distributes over unions, so checking a
 * discriminant such as `type` still narrows it.
 */
export type RequestBody<T> = Partial<{ -readonly [K in keyof T]: T[K] }>
