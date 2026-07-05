import { Collection, ObjectId } from 'mongodb'
import type DbService from 'services/db'
import User from 'models/user'
import UserRepository from './user'
import { InvalidObjectIdError } from './errors'
import {
  MongoMemoryContext,
  startMongoMemoryServer,
  stopMongoMemoryServer,
} from '@test-helpers/mongo-memory'

describe('UserRepository', () => {
  let mongo: MongoMemoryContext
  let users: Collection<User>
  let repository: UserRepository

  beforeAll(async () => {
    mongo = await startMongoMemoryServer('user-repository-tests')
    users = mongo.db.collection<User>('users')
  })

  afterAll(async () => {
    await stopMongoMemoryServer(mongo)
  })

  beforeEach(async () => {
    await users.deleteMany({})
    const dbServiceLike: Pick<DbService, 'users'> = {
      users,
    }

    repository = new UserRepository(dbServiceLike as DbService)
    repository.onInit()
  })

  it('adds and removes quizzes for valid ids', async () => {
    const user = new User('alice', 'alice@example.com', 'pw', 'teacher')
    const inserted = await users.insertOne(user)
    const quizId = new ObjectId()

    await repository.addQuiz(inserted.insertedId, quizId)

    const afterAdd = await users.findOne({ _id: inserted.insertedId })
    expect(afterAdd?.quizzes).toEqual([quizId])

    await repository.removeQuiz(inserted.insertedId, quizId)

    const afterRemove = await users.findOne({ _id: inserted.insertedId })
    expect(afterRemove?.quizzes).toEqual([])
  })

  it('adds and removes results for valid ids', async () => {
    const user = new User('bob', 'bob@example.com', 'pw', 'student')
    const inserted = await users.insertOne(user)
    const resultId = new ObjectId()

    await repository.addResult(inserted.insertedId, resultId)

    const afterAdd = await users.findOne({ _id: inserted.insertedId })
    expect(afterAdd?.results).toEqual([resultId])

    await repository.removeResult(inserted.insertedId, resultId)

    const afterRemove = await users.findOne({ _id: inserted.insertedId })
    expect(afterRemove?.results).toEqual([])
  })

  it('throws for invalid ids in mutation methods', async () => {
    const user = new User('charlie', 'charlie@example.com', 'pw', 'student')
    const inserted = await users.insertOne(user)

    await expect(repository.addQuiz('not-an-id', new ObjectId())).rejects.toBeInstanceOf(
      InvalidObjectIdError
    )
    await expect(
      repository.addResult(inserted.insertedId, 'bad-id')
    ).rejects.toBeInstanceOf(InvalidObjectIdError)
    await expect(repository.removeQuiz('bad-id', new ObjectId())).rejects.toBeInstanceOf(
      InvalidObjectIdError
    )
    await expect(
      repository.removeResult(inserted.insertedId, 'bad-id')
    ).rejects.toBeInstanceOf(InvalidObjectIdError)

    const stored = await users.findOne({ _id: inserted.insertedId })
    expect(stored?.quizzes).toEqual([])
    expect(stored?.results).toEqual([])
  })

  it('looks up usernames and user ids', async () => {
    const user1 = new User('dana', 'dana@example.com', 'pw', 'student')
    const user2 = new User('eric', 'eric@example.com', 'pw', 'teacher')
    const insertManyResult = await users.insertMany([user1, user2])
    const ids = Object.values(insertManyResult.insertedIds)

    await expect(
      repository.getUsernames([ids[0], ids[1], 'bad-id'])
    ).rejects.toBeInstanceOf(InvalidObjectIdError)

    const usernames = await repository.getUsernames([ids[0], ids[1]])
    expect(usernames.sort()).toEqual(['dana', 'eric'])

    const foundIds = await repository.getUserIds(['eric'])
    expect(foundIds).toHaveLength(1)
    expect(foundIds[0].toString()).toEqual(ids[1].toString())
  })

  it('finds users by email and username', async () => {
    const user = new User('fran', 'fran@example.com', 'pw', 'teacher')
    await users.insertOne(user)

    const byEmail = await repository.findByEmail('fran@example.com')
    expect(byEmail?.username).toEqual('fran')

    const byUsername = await repository.findByUsername('fran')
    expect(byUsername?.email).toEqual('fran@example.com')
  })

  it('updates email and password for valid user ids', async () => {
    const user = new User('gina', 'gina@example.com', 'old', 'student')
    const inserted = await users.insertOne(user)

    await repository.updateEmail(inserted.insertedId, 'new@example.com')
    await repository.updatePassword(inserted.insertedId, 'new-password')

    const stored = await users.findOne({ _id: inserted.insertedId })
    expect(stored?.email).toEqual('new@example.com')
    expect(stored?.password).toEqual('new-password')
  })

  it('throws when updating email/password with invalid ids', async () => {
    const user = new User('helen', 'helen@example.com', 'old', 'student')
    const inserted = await users.insertOne(user)

    await expect(
      repository.updateEmail('bad-id', 'new@example.com')
    ).rejects.toBeInstanceOf(InvalidObjectIdError)
    await expect(
      repository.updatePassword('bad-id', 'new-password')
    ).rejects.toBeInstanceOf(InvalidObjectIdError)

    const stored = await users.findOne({ _id: inserted.insertedId })
    expect(stored?.email).toEqual('helen@example.com')
    expect(stored?.password).toEqual('old')
  })
})
