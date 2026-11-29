import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { ObjectId } from 'mongodb'
import UserService from './user'
import {
  createQuizRepoMock,
  createResultRepoMock,
  createUserRepoMock,
  QuizRepoMock,
  ResultRepoMock,
  UserRepoMock,
} from '@test-helpers/repo-mocks'
import { createQuizEntity, createStoredUser } from '@test-helpers/create-entity'

describe('UserService', () => {
  const originalJwtSecret = process.env.JWT_SECRET

  let userRepo: UserRepoMock
  let quizRepo: QuizRepoMock
  let resultRepo: ResultRepoMock
  let service: UserService

  beforeEach(() => {
    process.env.JWT_SECRET = 'test-secret'

    userRepo = createUserRepoMock()
    quizRepo = createQuizRepoMock()
    resultRepo = createResultRepoMock()

    service = new UserService(userRepo, quizRepo, resultRepo)
  })

  afterAll(() => {
    process.env.JWT_SECRET = originalJwtSecret
  })

  it('returns user without password in getUserById', async () => {
    const stored = createStoredUser({ password: 'secret-password' })
    userRepo.findById.mockResolvedValue(stored)

    const user = await service.getUserById(stored._id)

    expect(user).toEqual({
      _id: stored._id.toHexString(),
      date: stored.date,
      username: stored.username,
      email: stored.email,
      role: stored.role,
    })
  })

  it('does not return fields left over in old user documents', async () => {
    const stored = {
      ...createStoredUser(),
      quizzes: [new ObjectId()],
      results: [new ObjectId()],
    }
    userRepo.findById.mockResolvedValue(stored)

    const user = await service.getUserById(stored._id)

    expect(user).not.toHaveProperty('quizzes')
    expect(user).not.toHaveProperty('results')
  })

  it('returns public user data in getPublicUserById', async () => {
    const stored = createStoredUser({ password: 'secret-password' })
    userRepo.findById.mockResolvedValue(stored)

    const user = await service.getPublicUserById(stored._id)

    expect(user).toEqual({
      _id: stored._id.toHexString(),
      username: stored.username,
      role: stored.role,
    })
  })

  it('delegates username/id and quiz/result operations to repository', async () => {
    const userId = new ObjectId()
    const resolvedUser = createStoredUser({ _id: userId })

    userRepo.getUsernames.mockResolvedValue(['u1'])
    userRepo.getUserIds.mockResolvedValue([userId])
    userRepo.findById.mockResolvedValue(resolvedUser)

    await expect(service.getUsernamesFromIds([userId])).resolves.toEqual(['u1'])
    await expect(service.getIdsFromUsernames(['u1'])).resolves.toEqual([userId])
  })

  it("gets the ids of a user's quizzes and results from the repositories", async () => {
    const userId = new ObjectId()
    const quizIds = [new ObjectId()]
    const resultIds = [new ObjectId(), new ObjectId()]
    quizRepo.findIdsByUserId.mockResolvedValue(quizIds)
    resultRepo.findIdsByUserId.mockResolvedValue(resultIds)

    await expect(service.getUserQuizIds(userId)).resolves.toEqual(quizIds)
    await expect(service.getUserResultIds(userId)).resolves.toEqual(resultIds)
    expect(quizRepo.findIdsByUserId).toHaveBeenCalledWith(userId)
    expect(resultRepo.findIdsByUserId).toHaveBeenCalledWith(userId)
  })

  it('returns validation errors for unknown user or bad password in authorizeUser', async () => {
    userRepo.findByUsername.mockResolvedValueOnce(null)

    await expect(service.authorizeUser('missing-user', 'pw')).resolves.toEqual([
      null,
      {
        field: 'username',
        message: 'No matching username found.',
        value: 'missing-user',
      },
    ])

    const hashed = await bcrypt.hash('correct-password', 10)
    userRepo.findByUsername.mockResolvedValueOnce(
      createStoredUser({ username: 'alice', password: hashed })
    )

    await expect(
      service.authorizeUser('alice', 'wrong-password')
    ).resolves.toEqual([
      null,
      {
        field: 'password',
        message: 'Invalid credentials.',
      },
    ])
  })

  it('returns a signed JWT for authorized user', async () => {
    const hashed = await bcrypt.hash('correct-password', 10)
    const stored = createStoredUser({
      username: 'alice',
      role: 'teacher',
      password: hashed,
    })
    userRepo.findByUsername.mockResolvedValue(stored)

    const [token, error] = await service.authorizeUser(
      'alice',
      'correct-password'
    )

    expect(error).toBeNull()
    expect(token).not.toBeNull()

    const payload = jwt.verify(
      token as string,
      process.env.JWT_SECRET as string
    ) as {
      id: string
      name: string
      role: string
    }

    expect(payload).toMatchObject({
      id: stored._id.toString(),
      name: 'alice',
      role: 'teacher',
    })
  })

  it('changes user email when available and returns validation error on conflict', async () => {
    const userId = new ObjectId()

    userRepo.findByEmail.mockResolvedValueOnce(null)
    await expect(
      service.changeUserEmail(userId, 'free@example.com')
    ).resolves.toEqual([true, null])
    expect(userRepo.updateEmail).toHaveBeenCalledWith(
      userId,
      'free@example.com'
    )

    userRepo.findByEmail.mockResolvedValueOnce(
      createStoredUser({ email: 'used@example.com' })
    )
    await expect(
      service.changeUserEmail(userId, 'used@example.com')
    ).resolves.toEqual([
      false,
      {
        field: 'email',
        message: 'Email is already in use.',
        value: 'used@example.com',
      },
    ])
  })

  it('hashes password before updating it', async () => {
    const userId = new ObjectId()

    await service.changeUserPassword(userId, 'new-password')

    expect(userRepo.updatePassword).toHaveBeenCalledTimes(1)
    const [calledUserId, calledPassword] = userRepo.updatePassword.mock.calls[0]
    expect(calledUserId).toEqual(userId)
    expect(calledPassword).not.toEqual('new-password')
    expect(await bcrypt.compare('new-password', calledPassword)).toBe(true)
  })

  it('returns conflict errors during registerUser and inserts/signed token on success', async () => {
    userRepo.findByEmail.mockResolvedValueOnce(
      createStoredUser({ email: 'dup@example.com' })
    )
    userRepo.findByUsername.mockResolvedValueOnce(
      createStoredUser({ username: 'dup-user' })
    )

    await expect(
      service.registerUser({
        email: 'dup@example.com',
        username: 'dup-user',
        password: 'pw',
        role: 'student',
      })
    ).resolves.toEqual([
      null,
      [
        {
          field: 'email',
          message: 'Email is already in use.',
          value: 'dup@example.com',
        },
        {
          field: 'username',
          message: 'Username is already in use.',
          value: 'dup-user',
        },
      ],
    ])

    const insertedId = new ObjectId()
    userRepo.findByEmail.mockResolvedValueOnce(null)
    userRepo.findByUsername.mockResolvedValueOnce(null)
    userRepo.insert.mockResolvedValueOnce(insertedId)

    const [token, errors] = await service.registerUser({
      email: 'new@example.com',
      username: 'new-user',
      password: 'pw',
      role: 'student',
    })

    expect(errors).toBeNull()
    expect(token).not.toBeNull()

    const payload = jwt.verify(
      token as string,
      process.env.JWT_SECRET as string
    ) as {
      id: string
      name: string
      role: string
    }
    expect(payload).toMatchObject({
      id: insertedId.toString(),
      name: 'new-user',
      role: 'student',
    })
    expect(userRepo.insert).toHaveBeenCalledTimes(1)
  })

  it('throws not found when deleting missing user and cascades cleanup when deleting existing user', async () => {
    userRepo.findById.mockResolvedValueOnce(null)

    await expect(
      service.deleteUser(new ObjectId().toString())
    ).rejects.toMatchObject({
      name: 'NotFoundError',
    })

    const userId = new ObjectId()
    const quizId = new ObjectId()
    userRepo.findById.mockResolvedValueOnce(createStoredUser({ _id: userId }))
    resultRepo.deleteByUserId.mockResolvedValueOnce(1)
    resultRepo.deleteIfQuizIdIn.mockResolvedValueOnce(2)
    quizRepo.deleteByUserId.mockResolvedValueOnce(1)
    quizRepo.findByUserId.mockResolvedValueOnce([
      createQuizEntity({ _id: quizId, user: userId }),
    ])
    userRepo.delete.mockResolvedValueOnce(undefined)

    await service.deleteUser(userId)

    expect(resultRepo.deleteByUserId).toHaveBeenCalledWith(userId)
    expect(resultRepo.deleteIfQuizIdIn).toHaveBeenCalledWith([quizId])
    expect(quizRepo.deleteByUserId).toHaveBeenCalledWith(userId)
    expect(userRepo.delete).toHaveBeenCalledWith(userId)
  })
})
