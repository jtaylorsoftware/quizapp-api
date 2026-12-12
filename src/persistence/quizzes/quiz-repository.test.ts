import { Collection, ObjectId } from 'mongodb'
import Quiz from './quiz-model'
import { MultipleChoiceQuestion } from 'domain/quizzes/questiontypes'
import QuizRepository from 'persistence/quizzes/quiz-repository'
import { InvalidIdError } from 'domain/common/errors'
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
    repository = new QuizRepository(quizzes)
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

    const byOwner = await repository.findByUserId(ownerId.toHexString())
    expect(byOwner).toHaveLength(2)

    await expect(repository.findByUserId('bad-id')).rejects.toBeInstanceOf(
      InvalidIdError
    )
  })

  it('finds quiz ids by user id, oldest first, and throws for invalid id', async () => {
    const ownerId = new ObjectId()
    const owned = [createQuiz(ownerId), createQuiz(ownerId)]
    await quizzes.insertMany([...owned, createQuiz(new ObjectId())])

    const ids = await repository.findIdsByUserId(ownerId.toHexString())
    expect(ids).toEqual(owned.map((quiz) => quiz._id!.toString()))

    await expect(repository.findIdsByUserId('bad-id')).rejects.toBeInstanceOf(
      InvalidIdError
    )
  })

  it('pages quizzes by user id, newest first, with total count', async () => {
    const ownerId = new ObjectId()
    const owned = Array.from({ length: 5 }, () => createQuiz(ownerId))
    await quizzes.insertMany([...owned, createQuiz(new ObjectId())])
    // ObjectIds are created in insertion order; newest first is the reverse
    const expectedIds = owned.map((quiz) => quiz._id!.toString()).reverse()

    const first = await repository.findPageByUserId(ownerId.toHexString(), {
      page: 1,
      limit: 2,
    })
    expect(first).toMatchObject({ total: 5, page: 1, limit: 2 })
    expect(first.items.map((quiz) => quiz.id)).toEqual(expectedIds.slice(0, 2))

    const second = await repository.findPageByUserId(ownerId.toHexString(), {
      page: 2,
      limit: 2,
    })
    expect(second.items.map((quiz) => quiz.id)).toEqual(expectedIds.slice(2, 4))

    const last = await repository.findPageByUserId(ownerId.toHexString(), {
      page: 3,
      limit: 2,
    })
    expect(last.items.map((quiz) => quiz.id)).toEqual(expectedIds.slice(4))

    const pastEnd = await repository.findPageByUserId(ownerId.toHexString(), {
      page: 4,
      limit: 2,
    })
    expect(pastEnd).toMatchObject({ items: [], total: 5 })
  })

  it('returns an empty page with zero total when the user has no quizzes', async () => {
    await quizzes.insertOne(createQuiz(new ObjectId()))

    const page = await repository.findPageByUserId(new ObjectId().toHexString())
    expect(page).toEqual({ items: [], total: 0, page: 1, limit: 20 })
  })

  it('defaults and clamps page options', async () => {
    const ownerId = new ObjectId()
    await quizzes.insertMany([createQuiz(ownerId), createQuiz(ownerId)])

    const page = await repository.findPageByUserId(ownerId.toHexString(), {
      page: 0,
      limit: 1000,
    })
    expect(page).toMatchObject({ page: 1, limit: 100, total: 2 })
    expect(page.items).toHaveLength(2)
  })

  it('throws for invalid id in findPageByUserId', async () => {
    await expect(repository.findPageByUserId('bad-id')).rejects.toBeInstanceOf(
      InvalidIdError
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

    const deletedCount = await repository.deleteByUserId(ownerId.toHexString())
    expect(deletedCount).toEqual(2)

    const remaining = await quizzes.countDocuments({})
    expect(remaining).toEqual(1)
  })

  it('throws when deleteByUserId receives invalid id', async () => {
    await quizzes.insertOne(createQuiz(new ObjectId()))

    await expect(repository.deleteByUserId('bad-id')).rejects.toBeInstanceOf(
      InvalidIdError
    )

    const remaining = await quizzes.countDocuments({})
    expect(remaining).toEqual(1)
  })

  it('inserts a quiz, returning it saved, and finds it by id with string ids and no _id', async () => {
    const ownerId = new ObjectId().toHexString()
    const allowedId = new ObjectId().toHexString()
    const { questions, expiration } = createQuiz(new ObjectId())

    const inserted = await repository.insert({
      user: ownerId,
      title: 'Inserted Quiz',
      expiration,
      isPublic: false,
      questions,
      allowedUsers: [allowedId],
      showCorrectAnswers: true,
      allowMultipleResponses: false,
      publishResults: true,
    })
    const { id } = inserted

    const stored = await quizzes.findOne({ _id: new ObjectId(id) })
    expect(stored?.user).toEqual(new ObjectId(ownerId))
    expect(stored?.allowedUsers).toEqual([new ObjectId(allowedId)])

    const found = await repository.findById(id)
    expect(found).not.toHaveProperty('_id')
    expect(found).toMatchObject({
      id,
      date: stored?.date,
      user: ownerId,
      title: 'Inserted Quiz',
      allowedUsers: [allowedId],
      publishResults: true,
    })
    expect(inserted).toEqual(found)
  })

  it('updates the given fields, storing user ids as ObjectIds', async () => {
    const ownerId = new ObjectId()
    const { insertedId } = await quizzes.insertOne(createQuiz(ownerId))
    const allowedId = new ObjectId().toHexString()

    await repository.update(insertedId.toHexString(), {
      title: 'Updated',
      allowedUsers: [allowedId],
    })

    const stored = await quizzes.findOne({ _id: insertedId })
    expect(stored?.title).toEqual('Updated')
    expect(stored?.user).toEqual(ownerId)
    expect(stored?.allowedUsers).toEqual([new ObjectId(allowedId)])
  })
})
