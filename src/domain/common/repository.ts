import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'

/**
 * Stores and finds a generic domain object by id. Saving gives each its `id` and `date`, so the
 * ones it returns are {@link Saved}.
 */
export default interface IRepository<T> {
  /**
   * Saves a new `T`. Any `id` or `date` it has is ignored.
   * @returns Id given to it
   */
  insert(data: T): Promise<IdType>

  /**
   * Finds one by id.
   * @returns The match, or `null` if there is none
   */
  findById(id: IdType): Promise<Saved<T> | null>

  /**
   * Deletes one by id.
   */
  delete(id: IdType): Promise<void>
}
