import { Collection } from 'mongodb'
import Result from 'domain/results/result'
import ResultModel from './result-model'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import Repository from 'repositories/repository'
import { IResultRepository } from 'domain/results/result-repository'
import ResultMapper from './result-mapper'
import { toObjectId, toObjectIds } from 'persistence/common/objectid'
import { Page, PageOptions } from 'domain/common/paging'

export default class ResultRepository
  extends Repository<Result, ResultModel>
  implements IResultRepository
{
  constructor(collection: Collection<ResultModel>) {
    super(collection, new ResultMapper())
  }

  async findByUserAndQuizId(
    userId: IdType,
    quizId: IdType
  ): Promise<Saved<Result> | null> {
    const resolvedUserId = toObjectId(userId)
    const resolvedQuizId = toObjectId(quizId)
    const doc = await this.collection.findOne({
      user: resolvedUserId,
      quiz: resolvedQuizId,
    })
    return doc == null ? null : this.mapper.fromEntity(doc)
  }

  async getResultCountForQuiz(quizId: IdType): Promise<number> {
    const resolvedQuizId = toObjectId(quizId)
    return await this.collection.countDocuments({
      quiz: resolvedQuizId,
    })
  }

  async findAllByQuizId(quizId: IdType): Promise<Saved<Result>[]> {
    const resolvedQuizId = toObjectId(quizId)
    return await this.collection
      .find({
        quiz: resolvedQuizId,
      })
      .map((doc) => this.mapper.fromEntity(doc))
      .toArray()
  }

  async findIdsByQuizId(quizId: IdType): Promise<IdType[]> {
    const resolvedQuizId = toObjectId(quizId)
    return this.collection
      .find({ quiz: resolvedQuizId }, { projection: { _id: 1 } })
      .sort({ _id: 1 })
      .map((result) => result._id.toHexString())
      .toArray()
  }

  async findByUserId(user: IdType): Promise<Saved<Result>[]> {
    const userId = toObjectId(user)
    return this.collection
      .find({ user: userId })
      .sort({ _id: 1 })
      .map((doc) => this.mapper.fromEntity(doc))
      .toArray()
  }

  async findIdsByUserId(user: IdType): Promise<IdType[]> {
    const userId = toObjectId(user)
    return this.collection
      .find({ user: userId }, { projection: { _id: 1 } })
      .sort({ _id: 1 })
      .map((result) => result._id.toHexString())
      .toArray()
  }

  async findPageByQuizId(
    quizId: IdType,
    opts?: PageOptions
  ): Promise<Page<Saved<Result>>> {
    const resolvedQuizId = toObjectId(quizId)
    return this.findConvertedPage({ quiz: resolvedQuizId }, opts)
  }

  async findPageByUserId(
    user: IdType,
    opts?: PageOptions
  ): Promise<Page<Saved<Result>>> {
    const userId = toObjectId(user)
    return this.findConvertedPage({ user: userId }, opts)
  }

  async deleteByUserId(user: IdType): Promise<number> {
    const userId = toObjectId(user)

    return (
      await this.collection.deleteMany({
        user: userId,
      })
    ).deletedCount
  }

  async deleteByQuizId(quiz: IdType): Promise<number> {
    const quizId = toObjectId(quiz)

    return (
      await this.collection.deleteMany({
        quiz: quizId,
      })
    ).deletedCount
  }

  async deleteIfQuizIdIn(quizIds: IdType[]): Promise<number> {
    const ids = toObjectIds(quizIds)

    return (
      await this.collection.deleteMany({
        quiz: { $in: ids },
      })
    ).deletedCount
  }
}
