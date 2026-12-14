import { WithId } from 'mongodb'
import Saved from 'domain/common/saved'
import Model from './model'

/**
 * Converts between a domain entity `T` and the `TModel` database model that stores it.
 */
export default interface IMapper<T, TModel extends Model> {
  /**
   * Converts a stored database model back to the `T` it stores.
   */
  fromModel(doc: WithId<TModel>): Saved<T>

  /**
   * Builds the database model to store for a new `T`, leaving out any `id`,
   * `createdAt` or `updatedAt` it has, since saving assigns those.
   */
  toModel(data: T): TModel

  /**
   * Builds the database model fields to set when replacing the given fields of a
   * `T`. Leaves out `id`, `createdAt` and `updatedAt`: an update cannot change
   * the first two, and the repository sets the last.
   */
  toUpdate(data: Partial<T>): Partial<TModel>
}
