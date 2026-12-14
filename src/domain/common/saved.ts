import { IdType } from './entity-id'

/**
 * A `T` that has been saved, so it has the `id` and `createdAt` that saving
 * gives it, and the `updatedAt` too if `T` has one.
 */
type Saved<T> = T & {
  readonly id: IdType
  readonly createdAt: Date
} & ('updatedAt' extends keyof T ? { readonly updatedAt: Date } : unknown)

export default Saved
