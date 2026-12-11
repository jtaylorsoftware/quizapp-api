import { Collection } from 'mongodb'
import Result from 'domain/results/result'
import ResultModel from './result-model'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import Repository, { IRepository } from 'repositories/repository'
import ResultMapper from './result-mapper'
import { toObjectId, toObjectIds } from 'persistence/common/objectid'
import { Page, PageOptions } from 'application/common/paging'

/**
 * Abstraction layer for result data access.
 */
export interface IResultRepository extends IRepository<Result> {
  /**
   * Finds a quiz result by the user id and quiz id
   * @param userId Id of user that has the result
   * @param quizId Id of quiz that the result is for
   */
  findByUserAndQuizId(
    userId: IdType,
    quizId: IdType
  ): Promise<Saved<Result> | null>

  /**
   * Gets the count of all quiz results with the given quiz id
   * @param quizId Id of quiz to count results for
   * @returns Count of results for the quiz
   */
  getResultCountForQuiz(quizId: IdType): Promise<number>

  /**
   * Finds all quiz results with the given quiz id
   * @param quizId Id of quiz that the result is for
   */
  findAllByQuizId(quizId: IdType): Promise<Saved<Result>[]>

  /**
   * Gets the ids of all quiz results with the given quiz id, oldest first.
   * @param quizId Id of quiz that the results are for
   */
  findIdsByQuizId(quizId: IdType): Promise<IdType[]>

  /**
   * Gets all quiz results for the user with `id` equal to `user`, oldest first.
   *
   * @param user id of the user to search by - results with a `user` field
   * equal to this value will be returned.
   */
  findByUserId(user: IdType): Promise<Saved<Result>[]>

  /**
   * Gets the ids of all quiz results for the user with `id` equal to `user`,
   * oldest first.
   *
   * @param user id of the user to search by
   */
  findIdsByUserId(user: IdType): Promise<IdType[]>

  /**
   * Gets one page of quiz results with the given quiz id, newest first.
   * @param quizId Id of quiz that the results are for
   * @param opts page number and size
   */
  findPageByQuizId(
    quizId: IdType,
    opts?: PageOptions
  ): Promise<Page<Saved<Result>>>

  /**
   * Gets one page of quiz results for the user with `id` equal to `user`,
   * newest first.
   *
   * @param user id of the user to search by - results with a `user` field
   * equal to this value will be returned.
   * @param opts page number and size
   */
  findPageByUserId(
    user: IdType,
    opts?: PageOptions
  ): Promise<Page<Saved<Result>>>

  /**
   * Deletes all quiz results for the user with `id` equal to `user`.
   *
   * @param user id of the user to search by - results with a `user` field
   * equal to this value will be deleted.
   *
   * @returns Count deleted.
   */
  deleteByUserId(user: IdType): Promise<number>

  /**
   * Deletes all quiz results for the quiz with `id` equal to `quiz`.
   *
   * @param quiz id of the quiz to search by - results with a `quiz` field
   * equal to this value will be deleted.
   *
   * @returns Count deleted.
   */
  deleteByQuizId(quiz: IdType): Promise<number>

  /**
   * Deletes quiz results by their `quiz` value.
   *
   * @param quizIds IDs of the quizzes to search by - results with a `quiz` field
   * equal to any of these values will be deleted.
   *
   * @returns Count deleted.
   */
  deleteIfQuizIdIn(quizIds: IdType[]): Promise<number>
}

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
