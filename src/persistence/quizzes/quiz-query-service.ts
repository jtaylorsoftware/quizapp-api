import { Collection, Document, Filter, WithId } from 'mongodb'
import { IdType } from 'domain/common/entity-id'
import { IQuizQueryService } from 'application/quizzes/quiz-query-service'
import {
  QuizFormResponse,
  QuizListingResponse,
  QuizResponse,
  toQuizFormResponse,
  toQuizListingResponse,
  toQuizResponse,
} from 'application/quizzes/dto/quiz'
import { Page, PageOptions } from 'application/common/paging'
import { ServiceInvariantError } from 'application/common/errors'
import { findPage } from 'persistence/common/paging'
import { toObjectId } from 'persistence/common/objectid'
import { lookupUsername, lookupUsernames } from 'persistence/common/lookup'
import ResultModel from 'persistence/results/result-model'
import UserModel from 'persistence/users/user-model'
import QuizModel from './quiz-model'
import QuizMapper from './quiz-mapper'

/**
 * A quiz document with the values {@link QuizQueryService} looks up added.
 */
type QuizDoc = WithId<QuizModel> & {
  resultsCount: number
  allowedUsernames: string[]
  ownerUsername?: string
}

export default class QuizQueryService implements IQuizQueryService {
  private readonly mapper = new QuizMapper()

  constructor(
    private readonly quizzes: Collection<QuizModel>,
    private readonly results: Collection<ResultModel>,
    private readonly users: Collection<UserModel>
  ) {}

  async findListingById(quizId: IdType): Promise<QuizListingResponse | null> {
    const [doc] = await this.find({ _id: toObjectId(quizId) }, this.countStages)
    return doc == null ? null : this.toListing(doc)
  }

  async findFullById(quizId: IdType): Promise<QuizResponse | null> {
    const [doc] = await this.find({ _id: toObjectId(quizId) }, this.fullStages)
    return doc == null ? null : this.toFull(doc)
  }

  async findFormById(quizId: IdType): Promise<QuizFormResponse | null> {
    const [doc] = await this.find(
      { _id: toObjectId(quizId) },
      lookupUsername(this.users.collectionName, 'user', 'ownerUsername')
    )
    if (doc == null) {
      return null
    }
    if (doc.ownerUsername == null) {
      throw new ServiceInvariantError('Quiz owner user could not be found')
    }
    return toQuizFormResponse(this.mapper.fromEntity(doc), doc.ownerUsername)
  }

  async findListingPageByUser(
    userId: IdType,
    opts?: PageOptions
  ): Promise<Page<QuizListingResponse>> {
    const page = await findPage<QuizModel, QuizDoc>(
      this.quizzes,
      { user: toObjectId(userId) },
      opts,
      this.countStages
    )
    return { ...page, items: page.items.map((doc) => this.toListing(doc)) }
  }

  async findFullPageByUser(
    userId: IdType,
    opts?: PageOptions
  ): Promise<Page<QuizResponse>> {
    const page = await findPage<QuizModel, QuizDoc>(
      this.quizzes,
      { user: toObjectId(userId) },
      opts,
      this.fullStages
    )
    return { ...page, items: page.items.map((doc) => this.toFull(doc)) }
  }

  async findListingsByUser(userId: IdType): Promise<QuizListingResponse[]> {
    const docs = await this.find({ user: toObjectId(userId) }, this.countStages)
    return docs.map((doc) => this.toListing(doc))
  }

  async findFullByUser(userId: IdType): Promise<QuizResponse[]> {
    const docs = await this.find({ user: toObjectId(userId) }, this.fullStages)
    return docs.map((doc) => this.toFull(doc))
  }

  async findResultIds(quizId: IdType): Promise<IdType[]> {
    return this.results
      .find({ quiz: toObjectId(quizId) }, { projection: { _id: 1 } })
      .sort({ _id: 1 })
      .map((result) => result._id.toHexString())
      .toArray()
  }

  /**
   * Finds the quizzes matching `filter`, oldest first, running `stages` on them. Every unpaged
   * read goes through this one aggregation so the values a response needs are joined in by the
   * database in a single round trip, instead of with a query per quiz.
   *
   * @param filter Which quizzes to find
   * @param stages Pipeline stages that add looked-up values to each match, such as
   *   {@link countStages} or {@link fullStages}
   * @returns The matching quiz documents, with what `stages` added, oldest first
   */
  private find(
    filter: Filter<QuizModel>,
    stages: Document[]
  ): Promise<QuizDoc[]> {
    return this.quizzes
      .aggregate<QuizDoc>([
        { $match: filter },
        { $sort: { _id: 1 } },
        ...stages,
      ])
      .toArray()
  }

  /**
   * Pipeline stages that set `resultsCount`, which every quiz response shows. The count runs
   * inside the `$lookup` so the results themselves are never loaded, and a quiz with no results
   * gets `0` rather than no value.
   *
   * @returns Stages to append after a quiz `$match`
   */
  private get countStages(): Document[] {
    return [
      {
        $lookup: {
          from: this.results.collectionName,
          localField: '_id',
          foreignField: 'quiz',
          pipeline: [{ $count: 'n' }],
          as: 'resultsCount',
        },
      },
      {
        $set: { resultsCount: { $ifNull: [{ $first: '$resultsCount.n' }, 0] } },
      },
    ]
  }

  /**
   * Pipeline stages that set `resultsCount` and `allowedUsernames`. Full quiz responses show
   * allowed users by username, but documents store their ids, so the names are looked up here.
   * Listings don't show them, so they use {@link countStages} and skip this lookup.
   *
   * @returns Stages to append after a quiz `$match`
   */
  private get fullStages(): Document[] {
    return [
      ...this.countStages,
      ...lookupUsernames(
        this.users.collectionName,
        'allowedUsers',
        'allowedUsernames'
      ),
    ]
  }

  /**
   * Converts a document to a listing. Goes through the domain entity so the response is built by
   * the same `to*Response` converter the rest of the application uses.
   *
   * @param doc A quiz document that went through {@link countStages}
   * @returns The quiz as a listing
   */
  private toListing(doc: QuizDoc): QuizListingResponse {
    return toQuizListingResponse(this.mapper.fromEntity(doc), doc.resultsCount)
  }

  /**
   * Converts a document to a full response. Goes through the domain entity so the response is
   * built by the same `to*Response` converter the rest of the application uses.
   *
   * @param doc A quiz document that went through {@link fullStages}
   * @returns The quiz in full
   */
  private toFull(doc: QuizDoc): QuizResponse {
    return toQuizResponse(
      this.mapper.fromEntity(doc),
      doc.resultsCount,
      doc.allowedUsernames
    )
  }
}
