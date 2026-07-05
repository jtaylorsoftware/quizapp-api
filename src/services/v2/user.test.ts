import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { ObjectId, WithId } from 'mongodb'
import User from 'models/user'
import UserServiceV2 from './user'
import {
  createQuizRepoMock,
  createResultRepoMock,
  createUserRepoMock,
  QuizRepoMock,
  ResultRepoMock,
  UserRepoMock,
} from '@test-helpers/repo-mocks'

function createStoredUser(overrides?: Partial<WithId<User>>): WithId<User> {
  const user = new User(
    'alice',
    'alice@example.com',
    'hashed',
    'teacher'
  ) as WithId<User>
  user._id = new ObjectId()
  user.quizzes = []
  user.results = []
  return {
    ...user,
    ...overrides,
  }
}

describe('UserServiceV2', () => {
  const originalJwtSecret = process.env.JWT_SECRET

  let userRepo: UserRepoMock
  let quizRepo: QuizRepoMock
  let resultRepo: ResultRepoMock
  let service: UserServiceV2

  beforeEach(() => {
    process.env.JWT_SECRET = 'test-secret'

    userRepo = createUserRepoMock()
    quizRepo = createQuizRepoMock()
    resultRepo = createResultRepoMock()

    service = new UserServiceV2(userRepo, quizRepo, resultRepo)
  })

  afterAll(() => {
    process.env.JWT_SECRET = originalJwtSecret
  })

  it('returns user without password in getUserById', async () => {
    const stored = createStoredUser({ password: 'secret-password' })
    userRepo.findById.mockResolvedValue(stored)

    const user = await service.getUserById(stored._id)

    expect(user).toMatchObject({
      _id: stored._id,
      username: stored.username,
      email: stored.email,
    })
    expect(user).not.toHaveProperty('password')
  })

  it('returns public user data in getPublicUserById', async () => {
    const stored = createStoredUser({ password: 'secret-password' })
    userRepo.findById.mockResolvedValue(stored)

    const user = await service.getPublicUserById(stored._id)

    expect(user).toMatchObject({
      _id: stored._id,
      username: stored.username,
      quizzes: stored.quizzes,
      role: stored.role,
    })
    expect(user).not.toHaveProperty('password')
    expect(user).not.toHaveProperty('email')
    expect(user).not.toHaveProperty('results')
    expect(user).not.toHaveProperty('date')
  })

  it('delegates username/id and quiz/result operations to repository', async () => {
    const userId = new ObjectId()
    const quizId = new ObjectId()
    const resultId = new ObjectId()
    const resolvedUser = createStoredUser({
      quizzes: [quizId],
      results: [resultId],
    })

    userRepo.getUsernames.mockResolvedValue(['u1'])
    userRepo.getUserIds.mockResolvedValue([userId])
    userRepo.findById.mockResolvedValue(resolvedUser)

    await expect(service.getUsernamesFromIds([userId])).resolves.toEqual(['u1'])
    await expect(service.getIdsFromUsernames(['u1'])).resolves.toEqual([userId])
    await expect(service.getUserQuizzes(userId)).resolves.toEqual([quizId])
    await expect(service.getUserResults(userId)).resolves.toEqual([resultId])

    await service.addQuiz(userId, quizId)
    await service.removeQuiz(userId, quizId)
    await service.addResult(userId, resultId)
    await service.removeResult(userId, resultId)

    expect(userRepo.addQuiz).toHaveBeenCalledWith(userId, quizId)
    expect(userRepo.removeQuiz).toHaveBeenCalledWith(userId, quizId)
    expect(userRepo.addResult).toHaveBeenCalledWith(userId, resultId)
    expect(userRepo.removeResult).toHaveBeenCalledWith(userId, resultId)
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

    const userId = new ObjectId().toString()
    const quizId = new ObjectId()
    userRepo.findById.mockResolvedValueOnce(
      createStoredUser({ quizzes: [quizId] })
    )
    resultRepo.deleteByUserId.mockResolvedValueOnce(1)
    resultRepo.deleteIfQuizIdIn.mockResolvedValueOnce(2)
    quizRepo.deleteByUserId.mockResolvedValueOnce(1)
    userRepo.delete.mockResolvedValueOnce(undefined)

    await service.deleteUser(userId)

    expect(resultRepo.deleteByUserId).toHaveBeenCalledWith(userId)
    expect(resultRepo.deleteIfQuizIdIn).toHaveBeenCalledWith([quizId])
    expect(quizRepo.deleteByUserId).toHaveBeenCalledWith(userId)
    expect(userRepo.delete).toHaveBeenCalledWith(userId)
  })
})
