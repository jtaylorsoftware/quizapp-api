import { Collection, ObjectId } from 'mongodb'
import type DbService from 'services/db'
import Quiz from 'models/quiz'
import { MultipleChoiceQuestion } from 'models/questiontypes'
import QuizRepository from './quiz'
import { InvalidObjectIdError } from './errors'
import {
  MongoMemoryContext,
  startMongoMemoryServer,
  stopMongoMemoryServer,
} from '@test-helpers/mongo-memory'

describe('QuizRepository', () => {
  let mongo: MongoMemoryContext
  let quizzes: Collection<Quiz>
  let repository: QuizRepository

  beforeAll(async () => {
    mongo = await startMongoMemoryServer('quiz-repository-tests')
    quizzes = mongo.db.collection<Quiz>('quizzes')
  })

  afterAll(async () => {
    await stopMongoMemoryServer(mongo)
  })

  beforeEach(async () => {
    await quizzes.deleteMany({})
    const dbServiceLike: Pick<DbService, 'quizzes'> = {
      quizzes,
    }

    repository = new QuizRepository(dbServiceLike as DbService)
    repository.onInit()
  })

  function createQuiz(ownerId: ObjectId): Quiz {
    const question: MultipleChoiceQuestion = {
      type: 'MultipleChoice',
      text: 'Question',
      correctAnswer: 0,
      answers: [{ text: 'A' }, { text: 'B' }],
    }

    return new Quiz(
      ownerId,
      'Sample Quiz',
      new Date(Date.now() + 60_000).toISOString(),
      true,
      [question]
    )
  }

  it('finds quizzes by user id and throws for invalid id', async () => {
    const ownerId = new ObjectId()
    const otherOwnerId = new ObjectId()

    await quizzes.insertMany([
      createQuiz(ownerId),
      createQuiz(ownerId),
      createQuiz(otherOwnerId),
    ])

    const byOwner = await repository.findByUserId(ownerId)
    expect(byOwner).toHaveLength(2)

    await expect(repository.findByUserId('bad-id')).rejects.toBeInstanceOf(
      InvalidObjectIdError
    )
  })

  it('deletes quizzes by user id and returns deleted count', async () => {
    const ownerId = new ObjectId()
    const otherOwnerId = new ObjectId()

    await quizzes.insertMany([
      createQuiz(ownerId),
      createQuiz(ownerId),
      createQuiz(otherOwnerId),
    ])

    const deletedCount = await repository.deleteByUserId(ownerId)
    expect(deletedCount).toEqual(2)

    const remaining = await quizzes.countDocuments({})
    expect(remaining).toEqual(1)
  })

  it('throws when deleteByUserId receives invalid id', async () => {
    await quizzes.insertOne(createQuiz(new ObjectId()))

    await expect(repository.deleteByUserId('bad-id')).rejects.toBeInstanceOf(
      InvalidObjectIdError
    )

    const remaining = await quizzes.countDocuments({})
    expect(remaining).toEqual(1)
  })
})
