import { Collection } from 'mongodb'
import Quiz from 'domain/quizzes/quiz'
import QuizModel from './quiz-model'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import Repository from 'repositories/repository'
import { IQuizRepository } from 'domain/quizzes/quiz-repository'
import QuizMapper from './quiz-mapper'
import { toObjectId } from 'persistence/common/objectid'
import { Page, PageOptions } from 'domain/common/paging'

export default class QuizRepository
  extends Repository<Quiz, QuizModel>
  implements IQuizRepository
{
  constructor(collection: Collection<QuizModel>) {
    super(collection, new QuizMapper())
  }

  async findByUserId(user: IdType): Promise<Saved<Quiz>[]> {
    const userId = toObjectId(user)
    return this.collection
      .find({ user: userId })
      .map((doc) => this.mapper.fromEntity(doc))
      .toArray()
  }

  async findIdsByUserId(user: IdType): Promise<IdType[]> {
    const userId = toObjectId(user)
    return this.collection
      .find({ user: userId }, { projection: { _id: 1 } })
      .sort({ _id: 1 })
      .map((quiz) => quiz._id.toHexString())
      .toArray()
  }

  async findPageByUserId(
    user: IdType,
    opts?: PageOptions
  ): Promise<Page<Saved<Quiz>>> {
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
}
