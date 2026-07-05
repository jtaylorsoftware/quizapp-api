import { ObjectId, WithId } from 'mongodb'
import Quiz, { QuizUploadData } from 'models/quiz'
import { MultipleChoiceQuestion } from 'models/questiontypes'
import User from 'models/user'
import Result from 'models/result'
import QuizServiceV2 from './quiz'
import {
  createQuizRepoMock,
  createResultRepoMock,
  createUserRepoMock,
  QuizRepoMock,
  ResultRepoMock,
  UserRepoMock,
} from '@test-helpers/repo-mocks'

function createQuestion(): MultipleChoiceQuestion {
  return {
    type: 'MultipleChoice',
    text: 'Q1',
    correctAnswer: 0,
    answers: [{ text: 'A' }, { text: 'B' }],
  }
}

function createQuizEntity(overrides?: Partial<WithId<Quiz>>): WithId<Quiz> {
  const quiz = new Quiz(
    new ObjectId(),
    'Quiz',
    new Date(Date.now() + 60_000).toISOString(),
    true,
    [createQuestion()]
  ) as WithId<Quiz>

  quiz._id = new ObjectId()
  quiz.results = []

  return {
    ...quiz,
    ...overrides,
  }
}

function createUploadData(overrides?: Partial<QuizUploadData>): QuizUploadData {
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

describe('QuizServiceV2', () => {
  let quizRepo: QuizRepoMock
  let userRepo: UserRepoMock
  let resultRepo: ResultRepoMock
  let service: QuizServiceV2

  beforeEach(() => {
    quizRepo = createQuizRepoMock()
    userRepo = createUserRepoMock()
    resultRepo = createResultRepoMock()

    service = new QuizServiceV2(quizRepo, userRepo, resultRepo)
  })

  it('returns quizzes as listing format with counts', async () => {
    const quizzes = [
      createQuizEntity({
        questions: [createQuestion(), createQuestion()],
        results: [new ObjectId()],
      }),
    ]
    quizRepo.findByUserId.mockResolvedValue(quizzes)

    const listings = await service.getQuizzesByUserAsListing(
      new ObjectId().toString()
    )

    expect(listings).toHaveLength(1)
    expect(listings[0]).toMatchObject({
      title: quizzes[0].title,
      resultsCount: 1,
      questionCount: 2,
    })
    expect(listings[0]).not.toHaveProperty('questions')
    expect(listings[0]).not.toHaveProperty('results')
  })

  it('returns full quizzes with allowed usernames', async () => {
    const allowedIds = [new ObjectId(), new ObjectId()]
    const quiz = createQuizEntity({
      allowedUsers: allowedIds,
      results: [new ObjectId()],
      questions: [createQuestion(), createQuestion()],
    })

    quizRepo.findByUserId.mockResolvedValue([quiz])
    userRepo.getUsernames.mockResolvedValue(['u1', 'u2'])

    const full = await service.getFullQuizzesByUser(new ObjectId().toString())

    expect(full).toHaveLength(1)
    expect(full[0].allowedUsers).toEqual(['u1', 'u2'])
    expect(full[0].resultsCount).toEqual(1)
    expect(full[0].questionCount).toEqual(2)
  })

  it('enforces owner checks for getQuizListing/getFullQuiz and returns null when missing', async () => {
    const ownerId = new ObjectId()
    const quiz = createQuizEntity({ user: ownerId })

    quizRepo.findById.mockResolvedValueOnce(null)
    await expect(
      service.getQuizListing(new ObjectId().toString(), ownerId.toString())
    ).resolves.toBeNull()

    quizRepo.findById.mockResolvedValueOnce(quiz)
    await expect(
      service.getQuizListing(quiz._id.toString(), new ObjectId().toString())
    ).rejects.toMatchObject({
      name: 'PermissionError',
    })

    quizRepo.findById.mockResolvedValueOnce(quiz)
    userRepo.getUsernames.mockResolvedValueOnce([])
    await expect(
      service.getFullQuiz(quiz._id.toString(), ownerId.toString())
    ).resolves.not.toBeNull()
  })

  it('returns sanitized quiz form and enforces access control', async () => {
    const ownerId = new ObjectId()
    const viewerId = new ObjectId()
    const quiz = createQuizEntity({
      user: ownerId,
      isPublic: false,
      allowedUsers: [viewerId],
      questions: [createQuestion()],
    })

    quizRepo.findById.mockResolvedValueOnce(quiz)
    userRepo.getUsernames.mockResolvedValueOnce(['owner'])

    const form = await service.getQuizForm(
      quiz._id.toString(),
      viewerId.toString()
    )

    expect(form?.questions).toEqual([
      {
        type: 'MultipleChoice',
        text: 'Q1',
        answers: [{ text: 'A' }, { text: 'B' }],
      },
    ])
    expect(form?.user).toEqual('owner')

    quizRepo.findById.mockResolvedValueOnce(
      createQuizEntity({ isPublic: false, allowedUsers: [], user: ownerId })
    )
    await expect(
      service.getQuizForm(new ObjectId().toString(), viewerId.toString())
    ).rejects.toMatchObject({
      name: 'PermissionError',
    })
  })

  it('creates quiz when user exists and throws not found when user is missing', async () => {
    const ownerId = new ObjectId()
    const upload = createUploadData({ allowedUsers: ['alice'] })

    userRepo.findById.mockResolvedValueOnce(null)
    await expect(
      service.createQuiz(upload, ownerId.toString())
    ).rejects.toMatchObject({
      name: 'ServiceInvariantError',
    })

    userRepo.findById.mockResolvedValueOnce(
      Object.assign(new User('owner', 'o@example.com', 'pw', 'teacher'), {
        _id: ownerId,
        quizzes: [],
        results: [],
      }) as WithId<User>
    )
    userRepo.getUserIds.mockResolvedValueOnce([new ObjectId()])

    const quizId = new ObjectId()
    quizRepo.insert.mockResolvedValueOnce(quizId)

    const createdId = await service.createQuiz(upload, ownerId.toString())

    expect(createdId).toEqual(quizId)
    expect(userRepo.addQuiz).toHaveBeenCalledWith(ownerId, quizId)
  })

  it('returns validation errors for invalid updates and merges allowed users on success', async () => {
    const ownerId = new ObjectId()
    const quizId = new ObjectId()
    const existingResultId = new ObjectId()
    const responderId = new ObjectId()

    const original = createQuizEntity({
      _id: quizId,
      user: ownerId,
      questions: [createQuestion()],
      results: [existingResultId],
      allowedUsers: [],
      expiration: new Date(Date.now() + 60_000).toISOString(),
    })

    quizRepo.findById.mockResolvedValueOnce(null)
    await expect(
      service.updateQuiz(
        quizId.toString(),
        ownerId.toString(),
        createUploadData()
      )
    ).rejects.toMatchObject({
      name: 'NotFoundError',
    })

    quizRepo.findById.mockResolvedValueOnce(original)
    await expect(
      service.updateQuiz(
        quizId.toString(),
        new ObjectId().toString(),
        createUploadData()
      )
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
      service.updateQuiz(quizId.toString(), ownerId.toString(), incompatible)
    ).resolves.toEqual([
      {
        field: 'questions',
        message:
          'Cannot change correctAnswers or number of questions for existing quiz',
      },
    ])

    quizRepo.findById.mockResolvedValueOnce(original)
    resultRepo.findById.mockResolvedValueOnce(
      new Result(responderId, quizId, ownerId, [], 1) as WithId<Result>
    )
    userRepo.findById.mockResolvedValueOnce(
      Object.assign(new User('responder', 'r@example.com', 'pw', 'student'), {
        _id: responderId,
        quizzes: [],
        results: [],
      }) as WithId<User>
    )
    userRepo.getUserIds.mockResolvedValueOnce([new ObjectId()])

    const validEdits = createUploadData({ allowedUsers: ['existing-user'] })

    await expect(
      service.updateQuiz(quizId.toString(), ownerId.toString(), validEdits)
    ).resolves.toEqual([])

    expect(quizRepo.update).toHaveBeenCalledTimes(1)
    const [, updatedQuiz] = quizRepo.update.mock.calls[0]
    expect(updatedQuiz.allowedUsers).toEqual(
      expect.arrayContaining([responderId])
    )
  })

  it('deletes quiz and cleans related results with ownership enforcement', async () => {
    const ownerId = new ObjectId()
    const otherUserId = new ObjectId()
    const quizId = new ObjectId()
    const resultId = new ObjectId()

    quizRepo.findById.mockResolvedValueOnce(null)
    await expect(
      service.deleteQuiz(quizId.toString(), ownerId.toString())
    ).rejects.toMatchObject({
      name: 'NotFoundError',
    })

    const quiz = createQuizEntity({
      _id: quizId,
      user: ownerId,
      results: [resultId],
    })
    quizRepo.findById.mockResolvedValueOnce(quiz)
    await expect(
      service.deleteQuiz(quizId.toString(), otherUserId.toString())
    ).rejects.toMatchObject({
      name: 'PermissionError',
    })

    quizRepo.findById.mockResolvedValueOnce(quiz)
    resultRepo.findById.mockResolvedValueOnce(
      new Result(otherUserId, quizId, ownerId, [], 0) as WithId<Result>
    )

    await service.deleteQuiz(quizId.toString(), ownerId.toString())

    expect(resultRepo.delete).toHaveBeenCalledWith(resultId)
    expect(userRepo.removeResult).toHaveBeenCalledWith(otherUserId, resultId)
    expect(userRepo.removeQuiz).toHaveBeenCalledWith(ownerId, quizId.toString())
    expect(quizRepo.delete).toHaveBeenCalledWith(quizId.toString())
  })
})
