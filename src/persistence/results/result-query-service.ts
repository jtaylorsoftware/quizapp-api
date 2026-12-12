import { Collection, Document, Filter, ObjectId, WithId } from 'mongodb'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import Result from 'domain/results/result'
import { IResultQueryService } from 'application/results/result-query-service'
import {
  ResultConvertOptions,
  ResultListingResponse,
  ResultNames,
  ResultResponse,
  toResultListingResponse,
  toResultResponse,
} from 'application/results/dto/result'
import { Page, PageOptions } from 'application/common/paging'
import { ServiceInvariantError } from 'application/common/errors'
import { findPage } from 'persistence/common/paging'
import { toObjectId } from 'persistence/common/objectid'
import { lookupById, lookupUsername } from 'persistence/common/lookup'
import QuizModel from 'persistence/quizzes/quiz-model'
import UserModel from 'persistence/users/user-model'
import ResultModel from './result-model'
import ResultMapper from './result-mapper'

/**
 * The fields of the quiz a result is for that responses need.
 */
type QuizInfo = Pick<QuizModel, 'user' | 'title' | 'publishResults'>

/**
 * A result document with the values {@link ResultQueryService} looks up added.
 */
type ResultDoc = WithId<ResultModel> & {
  username?: string
  ownerUsername?: string
  quizInfo?: QuizInfo
}

/**
 * Decides from the quiz whether to leave out a result's score and answers.
 */
type Redact = (quiz: QuizInfo) => boolean

/**
 * Converts a result to a response, given the names it shows.
 */
type Convert<T> = (
  result: Saved<Result>,
  names: ResultNames,
  options: ResultConvertOptions
) => T

/** For a user's results: shown only for quizzes that publish their results. */
const redactUnpublished: Redact = (quiz) => !quiz.publishResults

/**
 * For results the caller has limited to one quiz owner's quizzes, such as a quiz's results. Only
 * that owner may see them, and an owner always sees the scores of their own quizzes.
 */
const redactNothing: Redact = () => false

/**
 * For one user's result for a quiz: shown if the quiz publishes its results or `viewer` owns it.
 * Unlike the other rules this depends on who is asking, because the service lets both the result's
 * user and the quiz's owner fetch a single result.
 *
 * @param viewer The id of the user asking to see the result
 * @returns A rule that redacts the result unless `viewer` may see its score and answers
 */
const redactUnlessVisibleTo =
  (viewer: ObjectId): Redact =>
  (quiz) =>
    !quiz.publishResults && !quiz.user.equals(viewer)

export default class ResultQueryService implements IResultQueryService {
  private readonly mapper = new ResultMapper()

  constructor(
    private readonly results: Collection<ResultModel>,
    private readonly quizzes: Collection<QuizModel>,
    private readonly users: Collection<UserModel>
  ) {}

  async findListingByUserAndQuiz(
    userId: IdType,
    quizId: IdType,
    viewerId: IdType
  ): Promise<ResultListingResponse | null> {
    return this.findOne(
      userId,
      quizId,
      redactUnlessVisibleTo(toObjectId(viewerId)),
      toResultListingResponse
    )
  }

  async findFullByUserAndQuiz(
    userId: IdType,
    quizId: IdType,
    viewerId: IdType
  ): Promise<ResultResponse | null> {
    return this.findOne(
      userId,
      quizId,
      redactUnlessVisibleTo(toObjectId(viewerId)),
      toResultResponse
    )
  }

  async findListingPageByUser(
    userId: IdType,
    opts?: PageOptions
  ): Promise<Page<ResultListingResponse>> {
    return this.findPage(
      { user: toObjectId(userId) },
      opts,
      redactUnpublished,
      toResultListingResponse
    )
  }

  async findFullPageByUser(
    userId: IdType,
    opts?: PageOptions
  ): Promise<Page<ResultResponse>> {
    return this.findPage(
      { user: toObjectId(userId) },
      opts,
      redactUnpublished,
      toResultResponse
    )
  }

  async findListingPageByUserAndQuizOwner(
    userId: IdType,
    quizOwnerId: IdType,
    opts?: PageOptions
  ): Promise<Page<ResultListingResponse>> {
    return this.findPage(
      { user: toObjectId(userId), quizOwner: toObjectId(quizOwnerId) },
      opts,
      redactNothing,
      toResultListingResponse
    )
  }

  async findFullPageByUserAndQuizOwner(
    userId: IdType,
    quizOwnerId: IdType,
    opts?: PageOptions
  ): Promise<Page<ResultResponse>> {
    return this.findPage(
      { user: toObjectId(userId), quizOwner: toObjectId(quizOwnerId) },
      opts,
      redactNothing,
      toResultResponse
    )
  }

  async findListingsByUser(userId: IdType): Promise<ResultListingResponse[]> {
    return this.findAll(
      { user: toObjectId(userId) },
      redactUnpublished,
      toResultListingResponse
    )
  }

  async findFullByUser(userId: IdType): Promise<ResultResponse[]> {
    return this.findAll(
      { user: toObjectId(userId) },
      redactUnpublished,
      toResultResponse
    )
  }

  async findListingPageByQuiz(
    quizId: IdType,
    opts?: PageOptions
  ): Promise<Page<ResultListingResponse>> {
    return this.findPage(
      { quiz: toObjectId(quizId) },
      opts,
      redactNothing,
      toResultListingResponse
    )
  }

  async findFullPageByQuiz(
    quizId: IdType,
    opts?: PageOptions
  ): Promise<Page<ResultResponse>> {
    return this.findPage(
      { quiz: toObjectId(quizId) },
      opts,
      redactNothing,
      toResultResponse
    )
  }

  async findListingsByQuiz(quizId: IdType): Promise<ResultListingResponse[]> {
    return this.findAll(
      { quiz: toObjectId(quizId) },
      redactNothing,
      toResultListingResponse
    )
  }

  async findFullByQuiz(quizId: IdType): Promise<ResultResponse[]> {
    return this.findAll(
      { quiz: toObjectId(quizId) },
      redactNothing,
      toResultResponse
    )
  }

  /**
   * Finds one user's result for a quiz. Uses an aggregation rather than `findOne` so the names
   * the response shows are joined in by the same {@link lookupStages} as every other read, and
   * `$limit` comes before them so they run for one document only.
   *
   * @param userId The id of the user who submitted the result
   * @param quizId The id of the quiz the result is for
   * @param redact Decides whether to leave out the score and answers
   * @param convert Builds the response: a listing or a full result
   * @returns The response, or `null` if the user has no result for the quiz
   * @throws InvalidIdError If `userId` or `quizId` isn't a valid id
   * @throws ServiceInvariantError If the result references a user or quiz that doesn't exist
   */
  private async findOne<T>(
    userId: IdType,
    quizId: IdType,
    redact: Redact,
    convert: Convert<T>
  ): Promise<T | null> {
    const [doc] = await this.results
      .aggregate<ResultDoc>([
        { $match: { user: toObjectId(userId), quiz: toObjectId(quizId) } },
        { $limit: 1 },
        ...this.lookupStages,
      ])
      .toArray()
    return doc == null ? null : this.toResponse(doc, redact, convert)
  }

  /**
   * Finds the results matching `filter`, oldest first, for the unpaged lists. The names each
   * result shows are joined in by the database in one round trip, instead of with three queries
   * per result.
   *
   * @param filter Which results to find: by user or by quiz
   * @param redact Decides, per result, whether to leave out the score and answers
   * @param convert Builds each response: a listing or a full result
   * @returns The responses, oldest first
   * @throws ServiceInvariantError If a result references a user or quiz that doesn't exist
   */
  private async findAll<T>(
    filter: Filter<ResultModel>,
    redact: Redact,
    convert: Convert<T>
  ): Promise<T[]> {
    const docs = await this.results
      .aggregate<ResultDoc>([
        { $match: filter },
        { $sort: { _id: 1 } },
        ...this.lookupStages,
      ])
      .toArray()
    return docs.map((doc) => this.toResponse(doc, redact, convert))
  }

  /**
   * Finds one page of the results matching `filter`, newest first. Passes {@link lookupStages}
   * to the shared `findPage` so the lookups run inside its `$facet` after `$skip` and `$limit`,
   * and so only for the results on the page.
   *
   * @param filter Which results to page through: by user or by quiz
   * @param opts Which page to get and its size; defaults apply when left out
   * @param redact Decides, per result, whether to leave out the score and answers
   * @param convert Builds each response: a listing or a full result
   * @returns The page, with the total count of matching results
   * @throws ServiceInvariantError If a result references a user or quiz that doesn't exist
   */
  private async findPage<T>(
    filter: Filter<ResultModel>,
    opts: PageOptions | undefined,
    redact: Redact,
    convert: Convert<T>
  ): Promise<Page<T>> {
    const page = await findPage<ResultModel, ResultDoc>(
      this.results,
      filter,
      opts,
      this.lookupStages
    )
    return {
      ...page,
      items: page.items.map((doc) => this.toResponse(doc, redact, convert)),
    }
  }

  /**
   * Pipeline stages that set `username`, `ownerUsername` and `quizInfo`. Results store only ids,
   * but responses show names and the quiz title, and redacting needs the quiz's owner and
   * `publishResults`. The quiz lookup is projected to just those fields so whole quizzes, with
   * their questions, aren't loaded.
   *
   * @returns Stages to append after a result `$match`
   */
  private get lookupStages(): Document[] {
    const users = this.users.collectionName
    return [
      ...lookupUsername(users, 'user', 'username'),
      ...lookupUsername(users, 'quizOwner', 'ownerUsername'),
      ...lookupById(this.quizzes.collectionName, 'quiz', 'quizInfo', {
        _id: 0,
        user: 1,
        title: 1,
        publishResults: 1,
      }),
      { $set: { quizInfo: { $first: '$quizInfo' } } },
    ]
  }

  /**
   * Converts a document to a response. A failed `$lookup` leaves its field unset rather than
   * failing the query, so this is where a dangling reference is caught. The checks run in the
   * order `ResultService` used before the lookups moved into the database, so a result with more
   * than one dangling reference still reports the same error.
   *
   * @param doc A result document that went through {@link lookupStages}
   * @param redact Decides whether to leave out the score and answers
   * @param convert Builds the response: a listing or a full result
   * @returns The response
   * @throws ServiceInvariantError If the result references a user or quiz that doesn't exist
   */
  private toResponse<T>(
    doc: ResultDoc,
    redact: Redact,
    convert: Convert<T>
  ): T {
    const { username, ownerUsername, quizInfo } = doc
    if (ownerUsername == null) {
      throw new ServiceInvariantError('Quiz owner user could not be found')
    }
    if (username == null) {
      throw new ServiceInvariantError('Result user could not be found')
    }
    if (quizInfo == null) {
      throw new ServiceInvariantError(
        'Result references a quiz that could not be found'
      )
    }
    return convert(
      this.mapper.fromEntity(doc),
      { username, ownerUsername, quizTitle: quizInfo.title },
      { redact: redact(quizInfo) }
    )
  }
}
