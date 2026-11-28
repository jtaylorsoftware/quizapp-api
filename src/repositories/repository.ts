import {
  Collection,
  ObjectId,
  OptionalUnlessRequiredId,
  Filter,
  WithId,
  UpdateFilter,
} from 'mongodb'
import Model from '../models/model'
import { toObjectId } from './objectid'

export interface IRepository<T extends Model> {
  insert(doc: T): Promise<ObjectId>
  findById(id: string | ObjectId): Promise<WithId<T> | null>
  delete(id: string | ObjectId): Promise<void>
  update(id: string | ObjectId, entity: Partial<T>): Promise<void>
}

export default class Repository<T extends Model> implements IRepository<T> {
  constructor(protected readonly collection: Collection<T>) {}

  /**
   * Adds an entity to the repository
   * @param doc entity document
   * @returns Inserted document
   */
  async insert(doc: T): Promise<ObjectId> {
    const { insertedId } = await this.collection.insertOne(
      doc as OptionalUnlessRequiredId<T>
    )
    return insertedId
  }

  /**
   * Finds a single entity by id
   * @param id
   * @returns Quiz data
   */
  async findById(id: string | ObjectId): Promise<WithId<T> | null> {
    const _id = toObjectId(id)
    return this.collection.findOne({ _id } as Filter<T>)
  }

  /**
   * Deletes a single entity by id
   * @param id
   */
  async delete(id: string | ObjectId): Promise<void> {
    const _id = toObjectId(id)
    await this.collection.deleteOne({ _id } as Filter<T>)
  }

  /**
   * Updates an entire entity
   * @param id
   * @param entity document to replace current values
   */
  async update(id: string | ObjectId, entity: Partial<T>): Promise<void> {
    const entityId = toObjectId(id)
    const { _id, ...doc } = entity
    await this.collection.findOneAndUpdate(
      { _id: entityId } as Filter<T>,
      { $set: { ...doc } } as UpdateFilter<T>
    )
  }
}
