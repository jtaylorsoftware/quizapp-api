import { ObjectId, WithId } from 'mongodb'
import { CreateQuizRequest, EditQuizRequest } from 'dto/quiz'

// Satisfies both requests so the same data can create or edit a quiz
type QuizRequestData = CreateQuizRequest & EditQuizRequest
import {
  createQuestion,
  createQuizEntity,
  createResultEntity,
} from '@test-helpers/create-entity'
import User from 'models/user'
import QuizService from './quiz'
import {
  createQuizRepoMock,
  createResultRepoMock,
  createUserRepoMock,
  QuizRepoMock,
  pageOf,
  ResultRepoMock,
  UserRepoMock,
} from '@test-helpers/repo-mocks'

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
  let service: QuizService

  beforeEach(() => {
    quizRepo = createQuizRepoMock()
    userRepo = createUserRepoMock()
    resultRepo = createResultRepoMock()

    service = new QuizService(quizRepo, userRepo, resultRepo)
  })

  it('returns quizzes as listing format with counts', async () => {
    const quizzes = [
      createQuizEntity({
        questions: [createQuestion(), createQuestion()],
      }),
    ]
    quizRepo.findPageByUserId.mockResolvedValue(pageOf(quizzes))
    resultRepo.getResultCountForQuiz.mockResolvedValue(1)

    const { items: listings, total } = await service.getQuizzesByUserAsListing(
      new ObjectId().toString()
    )

    expect(total).toEqual(1)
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
      questions: [createQuestion(), createQuestion()],
    })

    quizRepo.findPageByUserId.mockResolvedValue(pageOf([quiz]))
    userRepo.getUsernames.mockResolvedValue(['u1', 'u2'])
    resultRepo.getResultCountForQuiz.mockResolvedValue(1)

    const { items: full } = await service.getFullQuizzesByUser(
      new ObjectId().toString()
    )

    expect(full).toHaveLength(1)
    expect(full[0].allowedUsers).toEqual(['u1', 'u2'])
    expect(full[0].resultsCount).toEqual(1)
    expect(full[0].questionCount).toEqual(2)
  })

  it("lists all of a user's quizzes unpaged, as listings or full", async () => {
    const quiz = createQuizEntity({
      allowedUsers: [new ObjectId()],
      questions: [createQuestion()],
    })
    quizRepo.findByUserId.mockResolvedValue([quiz, quiz])
    userRepo.getUsernames.mockResolvedValue(['u1'])
    resultRepo.getResultCountForQuiz.mockResolvedValue(3)
    const userId = new ObjectId().toString()

    const listings = await service.listQuizzesByUserAsListing(userId)
    expect(listings).toHaveLength(2)
    expect(listings[0]).toMatchObject({ resultsCount: 3, questionCount: 1 })
    expect(listings[0]).not.toHaveProperty('questions')

    const full = await service.listFullQuizzesByUser(userId)
    expect(full).toHaveLength(2)
    expect(full[0]).toMatchObject({ allowedUsers: ['u1'], resultsCount: 3 })
    expect(quizRepo.findByUserId).toHaveBeenCalledWith(userId)
    expect(quizRepo.findPageByUserId).not.toHaveBeenCalled()
  })

  it('gets the result ids for a quiz from the repository', async () => {
    const quizId = new ObjectId()
    const resultIds = [new ObjectId(), new ObjectId()]
    resultRepo.findIdsByQuizId.mockResolvedValue(resultIds)

    await expect(service.getResultIdsForQuiz(quizId)).resolves.toEqual(
      resultIds
    )
    expect(resultRepo.findIdsByQuizId).toHaveBeenCalledWith(quizId)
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
  })

  it('returns validation errors for invalid updates and merges allowed users on success', async () => {
    const ownerId = new ObjectId()
    const quizId = new ObjectId()
    const responderId = new ObjectId()

    const original = createQuizEntity({
      _id: quizId,
      user: ownerId,
      questions: [createQuestion()],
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
    resultRepo.findAllByQuizId.mockResolvedValueOnce([
      createResultEntity({
        user: responderId,
        quiz: quizId,
        quizOwner: ownerId,
      }),
    ])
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
    })
    quizRepo.findById.mockResolvedValueOnce(quiz)
    await expect(
      service.deleteQuiz(quizId.toString(), otherUserId.toString())
    ).rejects.toMatchObject({
      name: 'PermissionError',
    })

    quizRepo.findById.mockResolvedValueOnce(quiz)
    resultRepo.findAllByQuizId.mockResolvedValueOnce([
      createResultEntity({ _id: resultId, user: otherUserId, quiz: quizId }),
    ])

    await service.deleteQuiz(quizId.toString(), ownerId.toString())

    expect(resultRepo.deleteByQuizId).toHaveBeenCalledWith(quizId.toString())
    expect(quizRepo.delete).toHaveBeenCalledWith(quizId.toString())
  })
})
