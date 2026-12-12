import { Collection, ObjectId } from 'mongodb'
import Quiz from './quiz-model'
import Result from 'persistence/results/result-model'
import User from 'persistence/users/user-model'
import QuizQueryService from './quiz-query-service'
import { MultipleChoiceQuestion } from 'domain/quizzes/questiontypes'
import { InvalidIdError } from 'domain/common/errors'
import { ServiceInvariantError } from 'application/common/errors'
import {
  MongoMemoryContext,
  startMongoMemoryServer,
  stopMongoMemoryServer,
} from '@test-helpers/mongo-memory'

describe('QuizQueryService', () => {
  let mongo: MongoMemoryContext
  let quizzes: Collection<Quiz>
  let results: Collection<Result>
  let users: Collection<User>
  let queries: QuizQueryService

  beforeAll(async () => {
    mongo = await startMongoMemoryServer('quiz-query-service-tests')
    quizzes = mongo.db.collection<Quiz>('quizzes')
    results = mongo.db.collection<Result>('results')
    users = mongo.db.collection<User>('users')
  })

  afterAll(async () => {
    await stopMongoMemoryServer(mongo)
  })

  beforeEach(async () => {
    await Promise.all([
      quizzes.deleteMany({}),
      results.deleteMany({}),
      users.deleteMany({}),
    ])
    queries = new QuizQueryService(quizzes, results, users)
  })

  const question: MultipleChoiceQuestion = {
    type: 'MultipleChoice',
    text: 'Question',
    correctAnswer: 0,
    answers: [{ text: 'A' }, { text: 'B' }],
  }

  function createQuiz(ownerId: ObjectId, allowedUsers: ObjectId[] = []): Quiz {
    return new Quiz(
      ownerId,
      'Sample Quiz',
      new Date(Date.now() + 60_000).toISOString(),
      false,
      [question, question],
      allowedUsers
    )
  }

  async function insertUser(username: string): Promise<ObjectId> {
    const user = new User(username, `${username}@example.com`, 'pw', 'student')
    const { insertedId } = await users.insertOne(user)
    return insertedId
  }

  async function insertResults(quizId: ObjectId, count: number) {
    const docs = Array.from(
      { length: count },
      () => new Result(new ObjectId(), quizId, new ObjectId(), [], 1)
    )
    await results.insertMany(docs)
    return docs.map((doc) => doc._id!.toHexString())
  }

  it('finds a quiz as a listing with its results counted', async () => {
    const ownerId = new ObjectId()
    const { insertedId } = await quizzes.insertOne(createQuiz(ownerId))
    await insertResults(insertedId, 3)
    await insertResults(new ObjectId(), 1)

    const listing = await queries.findListingById(insertedId.toHexString())

    expect(listing).toMatchObject({
      id: insertedId.toHexString(),
      user: ownerId.toHexString(),
      title: 'Sample Quiz',
      resultsCount: 3,
      questionCount: 2,
    })
    expect(listing).not.toHaveProperty('questions')
    expect(listing).not.toHaveProperty('_id')
  })

  it('finds a full quiz with allowed users as usernames, skipping missing users', async () => {
    const dana = await insertUser('dana')
    const eric = await insertUser('eric')
    const { insertedId } = await quizzes.insertOne(
      createQuiz(new ObjectId(), [dana, new ObjectId(), eric])
    )

    const quiz = await queries.findFullById(insertedId.toHexString())

    expect(quiz?.allowedUsers.sort()).toEqual(['dana', 'eric'])
    expect(quiz).toMatchObject({
      resultsCount: 0,
      questions: [question, question],
    })
  })

  it('returns null for a missing quiz and throws for an invalid id', async () => {
    const missing = new ObjectId().toHexString()
    await expect(queries.findListingById(missing)).resolves.toBeNull()
    await expect(queries.findFullById(missing)).resolves.toBeNull()
    await expect(queries.findFormById(missing)).resolves.toBeNull()

    await expect(queries.findListingById('bad-id')).rejects.toBeInstanceOf(
      InvalidIdError
    )
  })

  it("finds a quiz form with its owner's username and no correct answers", async () => {
    const ownerId = await insertUser('owner')
    const { insertedId } = await quizzes.insertOne(createQuiz(ownerId))

    const form = await queries.findFormById(insertedId.toHexString())

    expect(form).toMatchObject({ id: insertedId.toHexString(), user: 'owner' })
    expect(form?.questions[0]).toEqual({
      type: 'MultipleChoice',
      text: 'Question',
      answers: [{ text: 'A' }, { text: 'B' }],
    })
  })

  it('throws an invariant error for the form of a quiz whose owner is missing', async () => {
    const { insertedId } = await quizzes.insertOne(createQuiz(new ObjectId()))

    await expect(
      queries.findFormById(insertedId.toHexString())
    ).rejects.toBeInstanceOf(ServiceInvariantError)
  })

  it("lists all of a user's quizzes, oldest first, as listings or full", async () => {
    const ownerId = new ObjectId()
    const owned = [createQuiz(ownerId), createQuiz(ownerId)]
    await quizzes.insertMany([...owned, createQuiz(new ObjectId())])
    await insertResults(owned[1]._id!, 2)
    const expectedIds = owned.map((quiz) => quiz._id!.toHexString())

    const listings = await queries.findListingsByUser(ownerId.toHexString())
    expect(listings.map((quiz) => quiz.id)).toEqual(expectedIds)
    expect(listings.map((quiz) => quiz.resultsCount)).toEqual([0, 2])

    const full = await queries.findFullByUser(ownerId.toHexString())
    expect(full.map((quiz) => quiz.id)).toEqual(expectedIds)
    expect(full[0].questions).toHaveLength(2)
  })

  it('pages quizzes by user id, newest first, with total count', async () => {
    const ownerId = new ObjectId()
    const owned = Array.from({ length: 5 }, () => createQuiz(ownerId))
    await quizzes.insertMany([...owned, createQuiz(new ObjectId())])
    await insertResults(owned[4]._id!, 2)
    // ObjectIds are created in insertion order; newest first is the reverse
    const expectedIds = owned.map((quiz) => quiz._id!.toString()).reverse()

    const first = await queries.findListingPageByUser(ownerId.toHexString(), {
      page: 1,
      limit: 2,
    })
    expect(first).toMatchObject({ total: 5, page: 1, limit: 2 })
    expect(first.items.map((quiz) => quiz.id)).toEqual(expectedIds.slice(0, 2))
    expect(first.items.map((quiz) => quiz.resultsCount)).toEqual([2, 0])

    const second = await queries.findFullPageByUser(ownerId.toHexString(), {
      page: 2,
      limit: 2,
    })
    expect(second.items.map((quiz) => quiz.id)).toEqual(expectedIds.slice(2, 4))
    expect(second.items[0].questions).toHaveLength(2)

    const last = await queries.findListingPageByUser(ownerId.toHexString(), {
      page: 3,
      limit: 2,
    })
    expect(last.items.map((quiz) => quiz.id)).toEqual(expectedIds.slice(4))

    const pastEnd = await queries.findListingPageByUser(ownerId.toHexString(), {
      page: 4,
      limit: 2,
    })
    expect(pastEnd).toMatchObject({ items: [], total: 5 })
  })

  it('returns an empty page with zero total when the user has no quizzes', async () => {
    await quizzes.insertOne(createQuiz(new ObjectId()))

    const page = await queries.findFullPageByUser(new ObjectId().toHexString())
    expect(page).toEqual({ items: [], total: 0, page: 1, limit: 20 })
  })

  it('defaults and clamps page options', async () => {
    const ownerId = new ObjectId()
    await quizzes.insertMany([createQuiz(ownerId), createQuiz(ownerId)])

    const page = await queries.findListingPageByUser(ownerId.toHexString(), {
      page: 0,
      limit: 1000,
    })
    expect(page).toMatchObject({ page: 1, limit: 100, total: 2 })
    expect(page.items).toHaveLength(2)
  })

  it('throws for invalid user ids', async () => {
    await expect(
      queries.findListingPageByUser('bad-id')
    ).rejects.toBeInstanceOf(InvalidIdError)
    await expect(queries.findFullByUser('bad-id')).rejects.toBeInstanceOf(
      InvalidIdError
    )
  })

  it('finds result ids for a quiz, oldest first, and throws for invalid id', async () => {
    const quizId = new ObjectId()
    const resultIds = await insertResults(quizId, 2)
    await insertResults(new ObjectId(), 1)

    await expect(queries.findResultIds(quizId.toHexString())).resolves.toEqual(
      resultIds
    )
    await expect(queries.findResultIds('bad-id')).rejects.toBeInstanceOf(
      InvalidIdError
    )
  })
})
