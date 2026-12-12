import { Collection } from 'mongodb'
import Quiz from 'domain/quizzes/quiz'
import QuizModel from './quiz-model'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import { IQuizRepository } from 'domain/quizzes/quiz-repository'
import QuizMapper from './quiz-mapper'
import { toObjectId } from 'persistence/common/objectid'

export default class QuizRepository implements IQuizRepository {
  private readonly mapper = new QuizMapper()

  constructor(private readonly collection: Collection<QuizModel>) {}

  async insert(data: Quiz): Promise<Saved<Quiz>> {
    const doc = this.mapper.toEntity(data)
    const { insertedId } = await this.collection.insertOne(doc)
    return this.mapper.fromEntity({ ...doc, _id: insertedId })
  }

  async findById(id: IdType): Promise<Saved<Quiz> | null> {
    const doc = await this.collection.findOne({ _id: toObjectId(id) })
    return doc == null ? null : this.mapper.fromEntity(doc)
  }

  async findByUserId(user: IdType): Promise<Saved<Quiz>[]> {
    return this.collection
      .find({ user: toObjectId(user) })
      .sort({ _id: 1 })
      .map((doc) => this.mapper.fromEntity(doc))
      .toArray()
  }

  async findIdsByUserId(user: IdType): Promise<IdType[]> {
    return this.collection
      .find({ user: toObjectId(user) }, { projection: { _id: 1 } })
      .sort({ _id: 1 })
      .map((quiz) => quiz._id.toHexString())
      .toArray()
  }

  async update(id: IdType, data: Partial<Quiz>): Promise<void> {
    await this.collection.updateOne(
      { _id: toObjectId(id) },
      { $set: this.mapper.toUpdate(data) }
    )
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
}
