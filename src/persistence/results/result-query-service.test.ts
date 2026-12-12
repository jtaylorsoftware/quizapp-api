import { Collection, ObjectId } from 'mongodb'
import Result from './result-model'
import Quiz from 'persistence/quizzes/quiz-model'
import User from 'persistence/users/user-model'
import ResultQueryService from './result-query-service'
import { GradedAnswer } from 'domain/results/answertypes'
import { InvalidIdError } from 'domain/common/errors'
import { ServiceInvariantError } from 'application/common/errors'
import {
  MongoMemoryContext,
  startMongoMemoryServer,
  stopMongoMemoryServer,
} from '@test-helpers/mongo-memory'

describe('ResultQueryService', () => {
  let mongo: MongoMemoryContext
  let results: Collection<Result>
  let quizzes: Collection<Quiz>
  let users: Collection<User>
  let queries: ResultQueryService

  beforeAll(async () => {
    mongo = await startMongoMemoryServer('result-query-service-tests')
    results = mongo.db.collection<Result>('results')
    quizzes = mongo.db.collection<Quiz>('quizzes')
    users = mongo.db.collection<User>('users')
  })

  afterAll(async () => {
    await stopMongoMemoryServer(mongo)
  })

  let owner: ObjectId
  let student: ObjectId
  let quiz: ObjectId

  beforeEach(async () => {
    await Promise.all([
      results.deleteMany({}),
      quizzes.deleteMany({}),
      users.deleteMany({}),
    ])
    queries = new ResultQueryService(results, quizzes, users)

    owner = await insertUser('owner')
    student = await insertUser('student')
    quiz = await insertQuiz(owner, false)
  })

  const answers: GradedAnswer[] = [
    { type: 'MultipleChoice', choice: 0, isCorrect: true },
  ]

  async function insertUser(username: string): Promise<ObjectId> {
    const user = new User(username, `${username}@example.com`, 'pw', 'student')
    return (await users.insertOne(user)).insertedId
  }

  async function insertQuiz(
    quizOwner: ObjectId,
    publishResults: boolean
  ): Promise<ObjectId> {
    const doc = new Quiz(
      quizOwner,
      'Quiz title',
      new Date(Date.now() + 60_000).toISOString(),
      true,
      [],
      [],
      true,
      true,
      publishResults
    )
    return (await quizzes.insertOne(doc)).insertedId
  }

  async function insertResults(
    count: number,
    user = student,
    forQuiz = quiz,
    quizOwner = owner
  ): Promise<string[]> {
    const docs = Array.from(
      { length: count },
      () => new Result(user, forQuiz, quizOwner, answers, 1)
    )
    await results.insertMany(docs)
    return docs.map((doc) => doc._id!.toHexString())
  }

  it('looks up the names a result shows', async () => {
    const [id] = await insertResults(1)

    const [result] = await queries.findFullByQuiz(quiz.toHexString())

    expect(result).toEqual({
      id,
      date: expect.any(String),
      user: student.toHexString(),
      quiz: quiz.toHexString(),
      quizOwner: owner.toHexString(),
      score: 1,
      answers,
      username: 'student',
      ownerUsername: 'owner',
      quizTitle: 'Quiz title',
    })
  })

  it('leaves answers out of listings', async () => {
    await insertResults(1)

    const [listing] = await queries.findListingsByQuiz(quiz.toHexString())

    expect(listing).toMatchObject({ score: 1, username: 'student' })
    expect(listing).not.toHaveProperty('answers')
  })

  it("redacts a user's results for quizzes that don't publish them", async () => {
    const publishedQuiz = await insertQuiz(owner, true)
    await insertResults(1, student, quiz)
    await insertResults(1, student, publishedQuiz)

    const [hidden, shown] = await queries.findFullByUser(student.toHexString())

    expect(hidden).not.toHaveProperty('score')
    expect(hidden).not.toHaveProperty('answers')
    expect(shown).toMatchObject({ score: 1, answers })

    const page = await queries.findListingPageByUser(student.toHexString())
    // Newest first
    expect(page.items[0]).toHaveProperty('score')
    expect(page.items[1]).not.toHaveProperty('score')
  })

  it("doesn't redact a quiz's results", async () => {
    await insertResults(2)

    const full = await queries.findFullByQuiz(quiz.toHexString())
    const page = await queries.findFullPageByQuiz(quiz.toHexString())

    for (const result of [...full, ...page.items]) {
      expect(result).toMatchObject({ score: 1, answers })
    }
  })

  it("redacts a user's result for a quiz unless the viewer owns the quiz or it publishes results", async () => {
    await insertResults(1)
    const userId = student.toHexString()
    const quizId = quiz.toHexString()

    const forOwner = await queries.findFullByUserAndQuiz(
      userId,
      quizId,
      owner.toHexString()
    )
    expect(forOwner).toMatchObject({ score: 1, answers })

    const forStudent = await queries.findFullByUserAndQuiz(
      userId,
      quizId,
      userId
    )
    expect(forStudent).not.toHaveProperty('score')
    expect(forStudent).not.toHaveProperty('answers')

    const publishedQuiz = await insertQuiz(owner, true)
    await insertResults(1, student, publishedQuiz)
    const published = await queries.findListingByUserAndQuiz(
      userId,
      publishedQuiz.toHexString(),
      userId
    )
    expect(published).toMatchObject({ score: 1 })
  })

  it('returns null when the user has no result for the quiz', async () => {
    await expect(
      queries.findListingByUserAndQuiz(
        student.toHexString(),
        quiz.toHexString(),
        owner.toHexString()
      )
    ).resolves.toBeNull()
  })

  it('throws invariant errors for results referencing missing users or quizzes', async () => {
    const missingUserQuiz = await insertQuiz(owner, false)
    await insertResults(1, new ObjectId(), missingUserQuiz)
    await expect(
      queries.findFullByQuiz(missingUserQuiz.toHexString())
    ).rejects.toThrow(
      new ServiceInvariantError('Result user could not be found')
    )

    const missingOwnerQuiz = await insertQuiz(owner, false)
    await insertResults(1, student, missingOwnerQuiz, new ObjectId())
    await expect(
      queries.findFullByQuiz(missingOwnerQuiz.toHexString())
    ).rejects.toThrow(
      new ServiceInvariantError('Quiz owner user could not be found')
    )

    const missingQuiz = new ObjectId()
    await insertResults(1, student, missingQuiz)
    await expect(
      queries.findListingsByQuiz(missingQuiz.toHexString())
    ).rejects.toBeInstanceOf(ServiceInvariantError)
  })

  it("lists a user's or a quiz's results oldest first", async () => {
    const otherQuiz = await insertQuiz(owner, false)
    const byStudent = [
      ...(await insertResults(1, student, quiz)),
      ...(await insertResults(1, student, otherQuiz)),
    ]
    const forQuiz = [byStudent[0], ...(await insertResults(1, owner, quiz))]

    const listings = await queries.findListingsByUser(student.toHexString())
    expect(listings.map((result) => result.id)).toEqual(byStudent)

    const full = await queries.findFullByQuiz(quiz.toHexString())
    expect(full.map((result) => result.id)).toEqual(forQuiz)
  })

  it('pages results by quiz id, newest first', async () => {
    const expectedIds = (await insertResults(3)).reverse()
    await insertResults(1, student, await insertQuiz(owner, false))

    const first = await queries.findListingPageByQuiz(quiz.toHexString(), {
      limit: 2,
    })
    expect(first).toMatchObject({ total: 3, page: 1, limit: 2 })
    expect(first.items.map((result) => result.id)).toEqual(
      expectedIds.slice(0, 2)
    )

    const second = await queries.findFullPageByQuiz(quiz.toHexString(), {
      page: 2,
      limit: 2,
    })
    expect(second.items.map((result) => result.id)).toEqual(
      expectedIds.slice(2)
    )
  })

  it('pages results by user id, newest first', async () => {
    const otherQuiz = await insertQuiz(owner, false)
    const expectedIds = [
      ...(await insertResults(2, student, quiz)),
      ...(await insertResults(1, student, otherQuiz)),
    ].reverse()
    await insertResults(1, owner, quiz)

    const first = await queries.findFullPageByUser(student.toHexString(), {
      limit: 2,
    })
    expect(first).toMatchObject({ total: 3, page: 1, limit: 2 })
    expect(first.items.map((result) => result.id)).toEqual(
      expectedIds.slice(0, 2)
    )

    const second = await queries.findListingPageByUser(student.toHexString(), {
      page: 2,
      limit: 2,
    })
    expect(second.items.map((result) => result.id)).toEqual(
      expectedIds.slice(2)
    )
  })

  it("pages a user's results for one owner's quizzes, newest first, without redacting", async () => {
    const otherOwner = await insertUser('other-owner')
    // `quiz` doesn't publish its results
    const ownedQuizzes = [quiz, await insertQuiz(owner, true)]
    const expectedIds = [
      ...(await insertResults(2, student, ownedQuizzes[0])),
      ...(await insertResults(1, student, ownedQuizzes[1])),
    ].reverse()
    // Another owner's quiz, and another user's result for an owned quiz
    await insertResults(
      1,
      student,
      await insertQuiz(otherOwner, false),
      otherOwner
    )
    await insertResults(1, owner, quiz)

    const first = await queries.findFullPageByUserAndQuizOwner(
      student.toHexString(),
      owner.toHexString(),
      { limit: 2 }
    )
    expect(first).toMatchObject({ total: 3, page: 1, limit: 2 })
    expect(first.items.map((result) => result.id)).toEqual(
      expectedIds.slice(0, 2)
    )
    for (const result of first.items) {
      expect(result).toMatchObject({ score: 1, answers })
    }

    const second = await queries.findListingPageByUserAndQuizOwner(
      student.toHexString(),
      owner.toHexString(),
      { page: 2, limit: 2 }
    )
    expect(second).toMatchObject({ total: 3, page: 2, limit: 2 })
    expect(second.items.map((result) => result.id)).toEqual(
      expectedIds.slice(2)
    )
    expect(second.items[0]).toMatchObject({ score: 1 })

    await expect(
      queries.findListingPageByUserAndQuizOwner(
        student.toHexString(),
        new ObjectId().toHexString()
      )
    ).resolves.toMatchObject({ items: [], total: 0 })
  })

  it('throws for invalid ids', async () => {
    await expect(queries.findFullPageByQuiz('bad-id')).rejects.toBeInstanceOf(
      InvalidIdError
    )
    await expect(
      queries.findListingPageByUser('bad-id')
    ).rejects.toBeInstanceOf(InvalidIdError)
    await expect(
      queries.findFullByUserAndQuiz('bad-id', quiz.toHexString(), 'bad-id')
    ).rejects.toBeInstanceOf(InvalidIdError)
    await expect(
      queries.findFullPageByUserAndQuizOwner(student.toHexString(), 'bad-id')
    ).rejects.toBeInstanceOf(InvalidIdError)
  })
})
