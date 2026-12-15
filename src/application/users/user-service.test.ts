import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import UserService from './user-service'
import {
  createQuizRepoMock,
  createResultRepoMock,
  createUserRepoMock,
  QuizRepoMock,
  ResultRepoMock,
  UserRepoMock,
} from '@test-helpers/repo-mocks'
import { createId, createQuiz, createUser } from '@test-helpers/factories'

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

  it('throws the same InvalidCredentialsError for unknown user or bad password in authorizeUser', async () => {
    const generic = [{ message: 'Invalid username or password.' }]
    userRepo.findByUsername.mockResolvedValueOnce(null)

    await expect(
      service.authorizeUser('missing-user', 'pw')
    ).rejects.toMatchObject({
      name: 'InvalidCredentialsError',
      wrong: 'username',
      errors: generic,
    })

    const hashed = await bcrypt.hash('correct-password', 10)
    userRepo.findByUsername.mockResolvedValueOnce(
      createUser({ username: 'alice', password: hashed })
    )

    await expect(
      service.authorizeUser('alice', 'wrong-password')
    ).rejects.toMatchObject({
      name: 'InvalidCredentialsError',
      wrong: 'password',
      errors: generic,
    })
  })

  it('checks the current password in assertPassword', async () => {
    const hashed = await bcrypt.hash('correct-password', 10)
    const user = createUser({ password: hashed })
    userRepo.findById.mockResolvedValue(user)

    await expect(
      service.assertPassword(user.id, 'correct-password')
    ).resolves.toBeUndefined()
    await expect(
      service.assertPassword(user.id, 'wrong-password')
    ).rejects.toMatchObject({
      name: 'IncorrectPasswordError',
      errors: [
        { field: 'currentPassword', message: 'Current password is incorrect.' },
      ],
    })

    userRepo.findById.mockResolvedValue(null)
    await expect(
      service.assertPassword(user.id, 'correct-password')
    ).rejects.toMatchObject({ name: 'AuthUserNotFoundError' })
  })

  it('returns a signed JWT for authorized user', async () => {
    const hashed = await bcrypt.hash('correct-password', 10)
    const stored = createUser({
      username: 'alice',
      role: 'teacher',
      password: hashed,
    })
    userRepo.findByUsername.mockResolvedValue(stored)

    const token = await service.authorizeUser('alice', 'correct-password')

    const payload = jwt.verify(token, process.env.JWT_SECRET as string) as {
      id: string
      name: string
      role: string
    }

    expect(payload).toMatchObject({
      id: stored.id,
      name: 'alice',
      role: 'teacher',
    })
  })

  it('changes user email when available and throws ConflictError when in use', async () => {
    const userId = createId()

    userRepo.findByEmail.mockResolvedValueOnce(null)
    await expect(
      service.changeUserEmail(userId, 'free@example.com')
    ).resolves.toBeUndefined()
    expect(userRepo.updateEmail).toHaveBeenCalledWith(
      userId,
      'free@example.com'
    )

    userRepo.findByEmail.mockResolvedValueOnce(
      createUser({ email: 'used@example.com' })
    )
    await expect(
      service.changeUserEmail(userId, 'used@example.com')
    ).rejects.toMatchObject({
      name: 'ConflictError',
      errors: [
        {
          field: 'email',
          message: 'Email is already in use.',
          value: 'used@example.com',
        },
      ],
    })
    expect(userRepo.updateEmail).toHaveBeenCalledTimes(1)
  })

  it('hashes password before updating it', async () => {
    const userId = createId()

    await service.changeUserPassword(userId, 'new-password')

    expect(userRepo.updatePassword).toHaveBeenCalledTimes(1)
    const [calledUserId, calledPassword] = userRepo.updatePassword.mock.calls[0]
    expect(calledUserId).toEqual(userId)
    expect(calledPassword).not.toEqual('new-password')
    expect(await bcrypt.compare('new-password', calledPassword)).toBe(true)
  })

  it('throws ConflictError during registerUser and inserts/signed token on success', async () => {
    userRepo.findByEmail.mockResolvedValueOnce(
      createUser({ email: 'dup@example.com' })
    )
    userRepo.findByUsername.mockResolvedValueOnce(
      createUser({ username: 'dup-user' })
    )

    await expect(
      service.registerUser({
        email: 'dup@example.com',
        username: 'dup-user',
        password: 'pw',
        role: 'student',
      })
    ).rejects.toMatchObject({
      name: 'ConflictError',
      errors: [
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
    })
    expect(userRepo.insert).not.toHaveBeenCalled()

    const inserted = createUser({ username: 'new-user', role: 'student' })
    userRepo.findByEmail.mockResolvedValueOnce(null)
    userRepo.findByUsername.mockResolvedValueOnce(null)
    userRepo.insert.mockResolvedValueOnce(inserted)

    const token = await service.registerUser({
      email: 'new@example.com',
      username: 'new-user',
      password: 'pw',
      role: 'student',
    })

    const payload = jwt.verify(token, process.env.JWT_SECRET as string) as {
      id: string
      name: string
      role: string
    }
    expect(payload).toMatchObject({
      id: inserted.id,
      name: 'new-user',
      role: 'student',
    })
    expect(userRepo.insert).toHaveBeenCalledTimes(1)
  })

  it('throws not found when deleting missing user and cascades cleanup when deleting existing user', async () => {
    userRepo.findById.mockResolvedValueOnce(null)

    await expect(service.deleteUser(createId())).rejects.toMatchObject({
      name: 'NotFoundError',
    })

    const userId = createId()
    const quizId = createId()
    userRepo.findById.mockResolvedValueOnce(createUser({ id: userId }))
    resultRepo.deleteByUserId.mockResolvedValueOnce(1)
    resultRepo.deleteIfQuizIdIn.mockResolvedValueOnce(2)
    quizRepo.deleteByUserId.mockResolvedValueOnce(1)
    quizRepo.findByUserId.mockResolvedValueOnce([
      createQuiz({ id: quizId, user: userId }),
    ])
    userRepo.delete.mockResolvedValueOnce(undefined)

    await service.deleteUser(userId)

    expect(resultRepo.deleteByUserId).toHaveBeenCalledWith(userId)
    expect(resultRepo.deleteIfQuizIdIn).toHaveBeenCalledWith([quizId])
    expect(quizRepo.deleteByUserId).toHaveBeenCalledWith(userId)
    expect(userRepo.delete).toHaveBeenCalledWith(userId)
  })
})
