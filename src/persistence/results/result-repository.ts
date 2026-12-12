import { Collection } from 'mongodb'
import Result from 'domain/results/result'
import ResultModel from './result-model'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import { IResultRepository } from 'domain/results/result-repository'
import ResultMapper from './result-mapper'
import { toObjectId, toObjectIds } from 'persistence/common/objectid'

export default class ResultRepository implements IResultRepository {
  private readonly mapper = new ResultMapper()

  constructor(private readonly collection: Collection<ResultModel>) {}

  async insert(data: Result): Promise<Saved<Result>> {
    const doc = this.mapper.toEntity(data)
    const { insertedId } = await this.collection.insertOne(doc)
    return this.mapper.fromEntity({ ...doc, _id: insertedId })
  }

  async findById(id: IdType): Promise<Saved<Result> | null> {
    const doc = await this.collection.findOne({ _id: toObjectId(id) })
    return doc == null ? null : this.mapper.fromEntity(doc)
  }

  async findByUserAndQuizId(
    userId: IdType,
    quizId: IdType
  ): Promise<Saved<Result> | null> {
    const doc = await this.collection.findOne({
      user: toObjectId(userId),
      quiz: toObjectId(quizId),
    })
    return doc == null ? null : this.mapper.fromEntity(doc)
  }

  async findByQuizId(quizId: IdType): Promise<Saved<Result>[]> {
    return this.collection
      .find({ quiz: toObjectId(quizId) })
      .sort({ _id: 1 })
      .map((doc) => this.mapper.fromEntity(doc))
      .toArray()
  }

  async findIdsByUserId(user: IdType): Promise<IdType[]> {
    return this.collection
      .find({ user: toObjectId(user) }, { projection: { _id: 1 } })
      .sort({ _id: 1 })
      .map((result) => result._id.toHexString())
      .toArray()
  }

  async delete(id: IdType): Promise<void> {
    await this.collection.deleteOne({ _id: toObjectId(id) })
  }

  async deleteByUserId(user: IdType): Promise<number> {
    const { deletedCount } = await this.collection.deleteMany({
      user: toObjectId(user),
    })
    return deletedCount
  }

  async deleteByQuizId(quiz: IdType): Promise<number> {
    const { deletedCount } = await this.collection.deleteMany({
      quiz: toObjectId(quiz),
    })
    return deletedCount
  }

  async deleteIfQuizIdIn(quizIds: readonly IdType[]): Promise<number> {
    const { deletedCount } = await this.collection.deleteMany({
      quiz: { $in: toObjectIds(quizIds) },
    })
    return deletedCount
  }
}
