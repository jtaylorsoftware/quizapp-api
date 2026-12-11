import { WithId } from 'mongodb'
import Saved from 'domain/common/saved'
import Model from './model'

/**
 * Converts between a domain object `T` and the `TEntity` database entity that stores it.
 */
export default interface IMapper<T, TEntity extends Model> {
  /**
   * Converts a stored database entity back to the `T` it stores.
   */
  fromEntity(doc: WithId<TEntity>): Saved<T>

  /**
   * Builds the database entity to store for a new `T`, leaving out any `id` or `date`
   * it has, since saving assigns those.
   */
  toEntity(data: T): TEntity

  /**
   * Builds the database entity fields to set when replacing the given fields of a
   * `T`. Leaves out `id` and `date`, which an update cannot change.
   */
  toUpdate(data: Partial<T>): Partial<TEntity>
}
