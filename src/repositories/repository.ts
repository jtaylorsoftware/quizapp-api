import { Collection, Filter, OptionalUnlessRequiredId, WithId } from 'mongodb'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import Model from 'persistence/common/model'
import IMapper from 'persistence/common/mapper'
import { toObjectId } from 'persistence/common/objectid'
import { Page, PageOptions } from 'domain/common/paging'
import IRepository from 'domain/common/repository'
import { findPage } from 'persistence/common/paging'

/**
 * Provides generic CRUD methods for repositories that persist domain objects as database entities.
 */
export default abstract class Repository<
  T,
  TEntity extends Model,
> implements IRepository<T> {
  constructor(
    protected readonly collection: Collection<TEntity>,
    protected readonly mapper: IMapper<T, TEntity>
  ) {}

  async insert(data: T): Promise<Saved<T>> {
    const doc = this.mapper.toEntity(data)
    const { insertedId } = await this.collection.insertOne(
      doc as OptionalUnlessRequiredId<TEntity>
    )
    return this.mapper.fromEntity({
      ...doc,
      _id: insertedId,
    } as WithId<TEntity>)
  }

  async findById(id: IdType): Promise<Saved<T> | null> {
    const _id = toObjectId(id)
    const doc = await this.collection.findOne({ _id } as Filter<TEntity>)
    return doc == null ? null : this.mapper.fromEntity(doc)
  }

  async delete(id: IdType): Promise<void> {
    const _id = toObjectId(id)
    await this.collection.deleteOne({ _id } as Filter<TEntity>)
  }

  /**
   * Replaces the given fields of one, except its `id` and `date`.
   * @param data values to replace current values with
   */
  async update(id: IdType, data: Partial<T>): Promise<void> {
    const _id = toObjectId(id)
    await this.collection.updateOne({ _id } as Filter<TEntity>, {
      $set: this.mapper.toUpdate(data),
    })
  }

  /**
   * Finds one page of database entities matching `filter`, newest first.
   */
  protected async findConvertedPage(
    filter: Filter<TEntity>,
    opts?: PageOptions
  ): Promise<Page<Saved<T>>> {
    const page = await findPage(this.collection, filter, opts)
    return {
      ...page,
      items: page.items.map((doc) => this.mapper.fromEntity(doc)),
    }
  }
}
