import { Collection } from 'mongodb'
import { IdType } from 'domain/common/entity-id'
import { IUserQueryService } from 'application/users/user-query-service'
import {
  PublicUserResponse,
  toPublicUserResponse,
  toUserProfileResponse,
  UserProfileResponse,
} from 'application/users/dto/user'
import { toObjectId } from 'persistence/common/objectid'
import QuizModel from 'persistence/quizzes/quiz-model'
import ResultModel from 'persistence/results/result-model'
import UserModel from './user-model'
import UserMapper from './user-mapper'

export default class UserQueryService implements IUserQueryService {
  private readonly mapper = new UserMapper()

  constructor(
    private readonly users: Collection<UserModel>,
    private readonly quizzes: Collection<QuizModel>,
    private readonly results: Collection<ResultModel>
  ) {}

  async findProfileById(userId: IdType): Promise<UserProfileResponse | null> {
    const doc = await this.users.findOne({ _id: toObjectId(userId) })
    return doc == null
      ? null
      : toUserProfileResponse(this.mapper.fromEntity(doc))
  }

  async findPublicById(userId: IdType): Promise<PublicUserResponse | null> {
    const doc = await this.users.findOne({ _id: toObjectId(userId) })
    return doc == null
      ? null
      : toPublicUserResponse(this.mapper.fromEntity(doc))
  }

  async findQuizIds(userId: IdType): Promise<IdType[]> {
    return this.quizzes
      .find({ user: toObjectId(userId) }, { projection: { _id: 1 } })
      .sort({ _id: 1 })
      .map((quiz) => quiz._id.toHexString())
      .toArray()
  }

  async findResultIds(userId: IdType): Promise<IdType[]> {
    return this.results
      .find({ user: toObjectId(userId) }, { projection: { _id: 1 } })
      .sort({ _id: 1 })
      .map((result) => result._id.toHexString())
      .toArray()
  }
}
