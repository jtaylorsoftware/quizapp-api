import { IdType } from './entity-id'

/**
 * A `T` that has been saved, so it has the `id` and creation `date` that
 * saving gives it.
 */
type Saved<T> = T & {
  readonly id: IdType
  readonly date: string
}

export default Saved
