import { Collection, ObjectId } from 'mongodb'
import User from './user-model'
import Quiz from 'persistence/quizzes/quiz-model'
import Result from 'persistence/results/result-model'
import UserQueryService from './user-query-service'
import { InvalidIdError } from 'domain/common/errors'
import {
  MongoMemoryContext,
  startMongoMemoryServer,
  stopMongoMemoryServer,
} from '@test-helpers/mongo-memory'

describe('UserQueryService', () => {
  let mongo: MongoMemoryContext
  let users: Collection<User>
  let quizzes: Collection<Quiz>
  let results: Collection<Result>
  let queries: UserQueryService

  beforeAll(async () => {
    mongo = await startMongoMemoryServer('user-query-service-tests')
    users = mongo.db.collection<User>('users')
    quizzes = mongo.db.collection<Quiz>('quizzes')
    results = mongo.db.collection<Result>('results')
  })

  afterAll(async () => {
    await stopMongoMemoryServer(mongo)
  })

  beforeEach(async () => {
    await Promise.all([
      users.deleteMany({}),
      quizzes.deleteMany({}),
      results.deleteMany({}),
    ])
    queries = new UserQueryService(users, quizzes, results)
  })

  it("finds a user's profile without their password or fields left over in old documents", async () => {
    const user = new User('dana', 'dana@example.com', 'secret', 'student')
    const { insertedId } = await users.insertOne({
      ...user,
      quizzes: [new ObjectId()],
      results: [new ObjectId()],
    } as User)

    const profile = await queries.findProfileById(insertedId.toHexString())

    expect(profile).toEqual({
      id: insertedId.toHexString(),
      createdAt: user.createdAt.toISOString(),
      username: 'dana',
      email: 'dana@example.com',
      role: 'student',
    })
  })

  it("finds a user's public data", async () => {
    const user = new User('eric', 'eric@example.com', 'secret', 'teacher')
    const { insertedId } = await users.insertOne(user)

    await expect(
      queries.findPublicById(insertedId.toHexString())
    ).resolves.toEqual({
      id: insertedId.toHexString(),
      username: 'eric',
      role: 'teacher',
    })
  })

  it('returns null for a missing user and throws for an invalid id', async () => {
    const missing = new ObjectId().toHexString()
    await expect(queries.findProfileById(missing)).resolves.toBeNull()
    await expect(queries.findPublicById(missing)).resolves.toBeNull()

    await expect(queries.findProfileById('bad-id')).rejects.toBeInstanceOf(
      InvalidIdError
    )
  })

  it("finds the ids of a user's quizzes and results, oldest first", async () => {
    const userId = new ObjectId()
    const expiration = new Date(Date.now() + 60_000)
    const owned = [
      new Quiz(userId, 'One', expiration),
      new Quiz(userId, 'Two', expiration),
    ]
    await quizzes.insertMany([
      ...owned,
      new Quiz(new ObjectId(), 'Other', expiration),
    ])
    const submitted = [
      new Result(userId, new ObjectId(), new ObjectId()),
      new Result(userId, new ObjectId(), new ObjectId()),
    ]
    await results.insertMany([
      ...submitted,
      new Result(new ObjectId(), new ObjectId(), new ObjectId()),
    ])

    await expect(queries.findQuizIds(userId.toHexString())).resolves.toEqual(
      owned.map((quiz) => quiz._id!.toHexString())
    )
    await expect(queries.findResultIds(userId.toHexString())).resolves.toEqual(
      submitted.map((result) => result._id!.toHexString())
    )

    await expect(queries.findQuizIds('bad-id')).rejects.toBeInstanceOf(
      InvalidIdError
    )
    await expect(queries.findResultIds('bad-id')).rejects.toBeInstanceOf(
      InvalidIdError
    )
  })
})
