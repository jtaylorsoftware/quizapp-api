import { Collection, ObjectId } from 'mongodb'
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

  it('finds users by ids, skipping missing ones, and throws for invalid ids', async () => {
    const user1 = new User('dana', 'dana@example.com', 'pw', 'student')
    const user2 = new User('eric', 'eric@example.com', 'pw', 'teacher')
    const insertManyResult = await users.insertMany([user1, user2])
    const ids = Object.values(insertManyResult.insertedIds).map((id) =>
      id.toHexString()
    )

    await expect(
      repository.findByIds([...ids, 'bad-id'])
    ).rejects.toBeInstanceOf(InvalidIdError)

    const found = await repository.findByIds([
      ...ids,
      new ObjectId().toHexString(),
    ])
    expect(found.map((user) => user.username).sort()).toEqual(['dana', 'eric'])
    expect(found.find((user) => user.username === 'eric')).toMatchObject({
      id: ids[1],
      email: 'eric@example.com',
      role: 'teacher',
    })
  })

  it('finds users by usernames, skipping missing ones', async () => {
    const user1 = new User('dana', 'dana@example.com', 'pw', 'student')
    const user2 = new User('eric', 'eric@example.com', 'pw', 'teacher')
    const { insertedIds } = await users.insertMany([user1, user2])

    const found = await repository.findByUsernames(['eric', 'nobody'])
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({
      id: insertedIds[1].toHexString(),
      username: 'eric',
    })

    await expect(repository.findByUsernames([])).resolves.toEqual([])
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

  it('sets updatedAt when updating email or password, keeping createdAt', async () => {
    const created = new Date(Date.now() - 60_000)
    const { insertedId } = await users.insertOne({
      ...new User('jill', 'jill@example.com', 'old', 'student'),
      createdAt: created,
      updatedAt: created,
    })
    const id = insertedId.toHexString()

    await repository.updateEmail(id, 'jill2@example.com')
    const afterEmail = await users.findOne({ _id: insertedId })
    expect(afterEmail?.createdAt).toEqual(created)
    expect(afterEmail!.updatedAt.getTime()).toBeGreaterThan(created.getTime())

    await users.updateOne({ _id: insertedId }, { $set: { updatedAt: created } })
    await repository.updatePassword(id, 'new-password')
    const afterPassword = await users.findOne({ _id: insertedId })
    expect(afterPassword?.createdAt).toEqual(created)
    expect(afterPassword!.updatedAt.getTime()).toBeGreaterThan(
      created.getTime()
    )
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
    expect(byId?.createdAt).toBeInstanceOf(Date)
    expect(byId?.updatedAt).toEqual(byId?.createdAt)
    await expect(repository.findByEmail('ivan@example.com')).resolves.toEqual(
      byId
    )
    await expect(repository.findByUsername('ivan')).resolves.toEqual(byId)
  })
})
