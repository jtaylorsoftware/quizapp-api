import { Collection } from 'mongodb'
import User from './user-model'
import UserRepository from './user-repository'
import { InvalidIdError } from 'domain/common/errors'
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
    repository = new UserRepository(users)
  })

  it('looks up usernames and user ids', async () => {
    const user1 = new User('dana', 'dana@example.com', 'pw', 'student')
    const user2 = new User('eric', 'eric@example.com', 'pw', 'teacher')
    const insertManyResult = await users.insertMany([user1, user2])
    const ids = Object.values(insertManyResult.insertedIds)

    await expect(
      repository.getUsernames([
        ids[0].toHexString(),
        ids[1].toHexString(),
        'bad-id',
      ])
    ).rejects.toBeInstanceOf(InvalidIdError)

    const usernames = await repository.getUsernames([
      ids[0].toHexString(),
      ids[1].toHexString(),
    ])
    expect(usernames.sort()).toEqual(['dana', 'eric'])

    const foundIds = await repository.getUserIds(['eric'])
    expect(foundIds).toHaveLength(1)
    expect(foundIds[0]).toEqual(ids[1].toHexString())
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

    await repository.updateEmail(
      inserted.insertedId.toHexString(),
      'new@example.com'
    )
    await repository.updatePassword(
      inserted.insertedId.toHexString(),
      'new-password'
    )

    const stored = await users.findOne({ _id: inserted.insertedId })
    expect(stored?.email).toEqual('new@example.com')
    expect(stored?.password).toEqual('new-password')
  })

  it('throws when updating email/password with invalid ids', async () => {
    const user = new User('helen', 'helen@example.com', 'old', 'student')
    const inserted = await users.insertOne(user)

    await expect(
      repository.updateEmail('bad-id', 'new@example.com')
    ).rejects.toBeInstanceOf(InvalidIdError)
    await expect(
      repository.updatePassword('bad-id', 'new-password')
    ).rejects.toBeInstanceOf(InvalidIdError)

    const stored = await users.findOne({ _id: inserted.insertedId })
    expect(stored?.email).toEqual('helen@example.com')
    expect(stored?.password).toEqual('old')
  })

  it('inserts a user, returning it saved, and finds it by id, email and username without _id', async () => {
    const inserted = await repository.insert({
      username: 'ivan',
      email: 'ivan@example.com',
      password: 'hashed',
      role: 'teacher',
    })
    const { id } = inserted
    const expected = {
      id,
      username: 'ivan',
      email: 'ivan@example.com',
      password: 'hashed',
      role: 'teacher',
    }

    const byId = await repository.findById(id)
    expect(byId).toMatchObject(expected)
    expect(byId).not.toHaveProperty('_id')
    expect(inserted).toEqual(byId)
    await expect(repository.findByEmail('ivan@example.com')).resolves.toEqual(
      byId
    )
    await expect(repository.findByUsername('ivan')).resolves.toEqual(byId)
  })
})
