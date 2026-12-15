import {
  CreateQuizRequest,
  EditQuizRequest,
  toQuizFormResponse,
} from 'application/quizzes/dto/quiz'

// Satisfies both requests so the same data can create or edit a quiz
type QuizRequestData = CreateQuizRequest & EditQuizRequest
import {
  createId,
  createQuestion,
  createQuiz,
  createResult,
  createUser,
} from '@test-helpers/factories'
import QuizService from './quiz-service'
import {
  createQuizRepoMock,
  createResultRepoMock,
  createUserRepoMock,
  QuizRepoMock,
  ResultRepoMock,
  UserRepoMock,
} from '@test-helpers/repo-mocks'
import {
  createQuizQueriesMock,
  QuizQueriesMock,
} from '@test-helpers/query-mocks'

function createUploadData(
  overrides?: Partial<QuizRequestData>
): QuizRequestData {
  return {
    title: 'Updated Quiz',
    expiration: new Date(Date.now() + 120_000).toISOString(),
    isPublic: true,
    questions: [createQuestion()],
    allowedUsers: [],
    showCorrectAnswers: true,
    allowMultipleResponses: false,
    publishResults: false,
    ...overrides,
  }
}

describe('QuizService', () => {
  let quizRepo: QuizRepoMock
  let userRepo: UserRepoMock
  let resultRepo: ResultRepoMock
  let quizQueries: QuizQueriesMock
  let service: QuizService

  beforeEach(() => {
    quizRepo = createQuizRepoMock()
    userRepo = createUserRepoMock()
    resultRepo = createResultRepoMock()
    quizQueries = createQuizQueriesMock()

    service = new QuizService(quizRepo, userRepo, resultRepo, quizQueries)
  })

  it('returns the quiz form only to users who may view the quiz', async () => {
    const ownerId = createId()
    const viewerId = createId()
    const quiz = createQuiz({
      user: ownerId,
      isPublic: false,
      allowedUsers: [viewerId],
    })
    const form = toQuizFormResponse(quiz, 'owner')

    quizRepo.findById.mockResolvedValueOnce(null)
    await expect(
      service.getQuizForm(createId(), viewerId)
    ).rejects.toMatchObject({ name: 'NotFoundError' })
    expect(quizQueries.findFormById).not.toHaveBeenCalled()

    quizRepo.findById.mockResolvedValueOnce(quiz)
    quizQueries.findFormById.mockResolvedValueOnce(form)
    await expect(service.getQuizForm(quiz.id, viewerId)).resolves.toEqual(form)
    expect(quizQueries.findFormById).toHaveBeenCalledWith(quiz.id)

    quizRepo.findById.mockResolvedValueOnce(quiz)
    await expect(
      service.getQuizForm(quiz.id, createId())
    ).rejects.toMatchObject({ name: 'PermissionError' })
  })

  it('throws an invariant error for the form of a quiz with no questions', async () => {
    const quiz = createQuiz({ questions: [] })
    quizRepo.findById.mockResolvedValueOnce(quiz)

    await expect(
      service.getQuizForm(quiz.id, createId())
    ).rejects.toMatchObject({ name: 'ServiceInvariantError' })
  })

  it('creates quiz when user exists and throws AuthUserNotFoundError when user does not exist', async () => {
    const ownerId = createId()
    const upload = createUploadData({ allowedUsers: ['alice'] })

    userRepo.findById.mockResolvedValueOnce(null)
    await expect(service.createQuiz(upload, ownerId)).rejects.toMatchObject({
      name: 'AuthUserNotFoundError',
    })

    const alice = createUser({ username: 'alice' })
    userRepo.findById.mockResolvedValueOnce(
      createUser({ id: ownerId, username: 'owner' })
    )
    userRepo.findByUsernames.mockResolvedValueOnce([alice])

    const quiz = createQuiz({ user: ownerId })
    quizRepo.insert.mockResolvedValueOnce(quiz)

    const createdId = await service.createQuiz(upload, ownerId)

    expect(createdId).toEqual(quiz.id)
    expect(userRepo.findByUsernames).toHaveBeenCalledWith(['alice'])
    expect(quizRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({ user: ownerId, allowedUsers: [alice.id] })
    )
  })

  it('returns validation errors for invalid updates and merges allowed users on success', async () => {
    const ownerId = createId()
    const quizId = createId()
    const responderId = createId()

    const original = createQuiz({
      id: quizId,
      user: ownerId,
      questions: [createQuestion()],
      allowedUsers: [],
      expiration: new Date(Date.now() + 60_000),
    })

    quizRepo.findById.mockResolvedValueOnce(null)
    await expect(
      service.updateQuiz(quizId, ownerId, createUploadData())
    ).rejects.toMatchObject({
      name: 'NotFoundError',
    })

    quizRepo.findById.mockResolvedValueOnce(original)
    await expect(
      service.updateQuiz(quizId, createId(), createUploadData())
    ).rejects.toMatchObject({
      name: 'PermissionError',
    })

    quizRepo.findById.mockResolvedValueOnce(original)
    const incompatible = createUploadData({
      questions: [
        {
          ...createQuestion(),
          correctAnswer: 1,
        },
      ],
    })

    await expect(
      service.updateQuiz(quizId, ownerId, incompatible)
    ).rejects.toMatchObject({
      name: 'ConflictError',
      errors: [
        {
          field: 'questions',
          message:
            'Cannot change correctAnswers or number of questions for existing quiz',
        },
      ],
    })
    expect(quizRepo.update).not.toHaveBeenCalled()

    const existingUser = createUser({ username: 'existing-user' })
    quizRepo.findById.mockResolvedValueOnce(original)
    resultRepo.findByQuizId.mockResolvedValueOnce([
      createResult({
        user: responderId,
        quiz: quizId,
        quizOwner: ownerId,
      }),
    ])
    userRepo.findByUsernames.mockResolvedValueOnce([existingUser])
    userRepo.findByIds.mockResolvedValueOnce([
      createUser({ id: responderId, username: 'responder' }),
    ])

    const validEdits = createUploadData({ allowedUsers: ['existing-user'] })

    await expect(
      service.updateQuiz(quizId, ownerId, validEdits)
    ).resolves.toBeUndefined()

    expect(userRepo.findByIds).toHaveBeenCalledWith([responderId])
    expect(quizRepo.update).toHaveBeenCalledTimes(1)
    const [, updatedQuiz] = quizRepo.update.mock.calls[0]
    expect(updatedQuiz.allowedUsers).toEqual([existingUser.id, responderId])
  })

  it('accepts an expired quiz keeping its expiration, but not a new expiration in the past', async () => {
    const ownerId = createId()
    const expiration = new Date(Date.now() - 60_000)
    const original = createQuiz({ user: ownerId, expiration })

    quizRepo.findById.mockResolvedValueOnce(original)
    resultRepo.findByQuizId.mockResolvedValueOnce([])
    userRepo.findByUsernames.mockResolvedValueOnce([])
    userRepo.findByIds.mockResolvedValueOnce([])
    // The same instant written with an offset still counts as unchanged.
    const unchanged = expiration.toISOString().replace('Z', '+00:00')
    await expect(
      service.updateQuiz(
        original.id,
        ownerId,
        createUploadData({ expiration: unchanged })
      )
    ).resolves.toBeUndefined()
    const [, updatedQuiz] = quizRepo.update.mock.calls[0]
    expect(updatedQuiz.expiration).toEqual(expiration)

    const changed = new Date(expiration.getTime() - 1000).toISOString()
    quizRepo.findById.mockResolvedValueOnce(original)
    await expect(
      service.updateQuiz(
        original.id,
        ownerId,
        createUploadData({ expiration: changed })
      )
    ).rejects.toMatchObject({
      name: 'ConflictError',
      errors: [
        {
          field: 'expiration',
          message: 'Expiration must be a date and time in the future',
          value: changed,
        },
      ],
    })
  })

  it('deletes quiz and cleans related results with ownership enforcement', async () => {
    const ownerId = createId()
    const otherUserId = createId()
    const quizId = createId()

    quizRepo.findById.mockResolvedValueOnce(null)
    await expect(service.deleteQuiz(quizId, ownerId)).rejects.toMatchObject({
      name: 'NotFoundError',
    })

    const quiz = createQuiz({
      id: quizId,
      user: ownerId,
    })
    quizRepo.findById.mockResolvedValueOnce(quiz)
    await expect(service.deleteQuiz(quizId, otherUserId)).rejects.toMatchObject(
      {
        name: 'PermissionError',
      }
    )

    quizRepo.findById.mockResolvedValueOnce(quiz)

    await service.deleteQuiz(quizId, ownerId)

    expect(resultRepo.deleteByQuizId).toHaveBeenCalledWith(quizId)
    expect(quizRepo.delete).toHaveBeenCalledWith(quizId)
  })
})
