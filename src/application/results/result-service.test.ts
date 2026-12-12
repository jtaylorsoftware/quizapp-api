import { Answer } from 'domain/results/answertypes'
import ResultService from './result-service'
import {
  createQuizRepoMock,
  createResultRepoMock,
  createUserRepoMock,
  QuizRepoMock,
  pageOf,
  ResultRepoMock,
  UserRepoMock,
} from '@test-helpers/repo-mocks'
import {
  createResult,
  createQuiz,
  createQuestion,
  createId,
} from '@test-helpers/factories'

describe('ResultService', () => {
  let quizRepo: QuizRepoMock
  let resultRepo: ResultRepoMock
  let userRepo: UserRepoMock
  let service: ResultService

  beforeEach(() => {
    quizRepo = createQuizRepoMock()
    resultRepo = createResultRepoMock()
    userRepo = createUserRepoMock()

    service = new ResultService(quizRepo, resultRepo, userRepo)
  })

  it('returns listing with redacted score/answers when quiz results are unpublished', async () => {
    const quizId = createId()
    const ownerId = createId()
    const userId = createId()
    const result = createResult({
      quiz: quizId,
      quizOwner: ownerId,
      user: userId,
      answers: [{ type: 'MultipleChoice', choice: 0, isCorrect: true }],
      score: 1,
    })

    resultRepo.findPageByUserId.mockResolvedValue(pageOf([result]))
    userRepo.getUsernames
      .mockResolvedValueOnce(['owner'])
      .mockResolvedValueOnce(['student'])
    quizRepo.findById.mockResolvedValue(
      createQuiz({
        id: quizId,
        user: ownerId,
        title: 'Quiz title',
        publishResults: false,
      })
    )

    const { items: listings } = await service.getAllResultsByUserAsListing(
      userId,
      userId
    )

    expect(listings).toHaveLength(1)
    expect(listings[0]).not.toHaveProperty('answers')
    expect(listings[0]).not.toHaveProperty('score')
    expect(listings[0]).toMatchObject({
      quizTitle: 'Quiz title',
      ownerUsername: 'owner',
      username: 'student',
    })
  })

  it("lists all of a user's results unpaged, redacting unpublished ones and leaving out ones the request user cannot view", async () => {
    const quizId = createId()
    const ownerId = createId()
    const userId = createId()
    const viewable = createResult({
      quiz: quizId,
      quizOwner: ownerId,
      user: userId,
      answers: [{ type: 'MultipleChoice', choice: 0, isCorrect: true }],
      score: 1,
    })
    // Neither submitted by nor for a quiz owned by the request user
    const hidden = createResult({
      quiz: quizId,
      quizOwner: createId(),
      user: createId(),
    })

    resultRepo.findByUserId.mockResolvedValue([viewable, hidden])
    userRepo.getUsernames.mockResolvedValue(['name'])
    quizRepo.findById.mockResolvedValue(
      createQuiz({ id: quizId, user: ownerId, publishResults: false })
    )

    const full = await service.listResultsByUserAsFull(userId, userId)
    expect(full).toHaveLength(1)
    expect(full[0].id).toEqual(viewable.id)
    expect(full[0]).not.toHaveProperty('answers')
    expect(full[0]).not.toHaveProperty('score')

    const listings = await service.listResultsByUserAsListing(userId, userId)
    expect(listings).toHaveLength(1)
    expect(listings[0]).not.toHaveProperty('score')
    expect(resultRepo.findPageByUserId).not.toHaveBeenCalled()
  })

  it('throws on forbidden access when requesting another users result', async () => {
    const quizId = createId()
    const ownerId = createId()
    const userId = createId()

    resultRepo.findByUserAndQuizId.mockResolvedValue(
      createResult({ quiz: quizId, quizOwner: ownerId, user: userId })
    )

    await expect(
      service.getFullUserResultForQuiz(userId, quizId, createId())
    ).rejects.toMatchObject({ name: 'PermissionError' })
  })

  it('returns full results for quiz owner only', async () => {
    const quizId = createId()
    const ownerId = createId()

    quizRepo.findById.mockResolvedValueOnce(
      createQuiz({ id: quizId, user: ownerId, publishResults: true })
    )
    resultRepo.findPageByQuizId.mockResolvedValueOnce(
      pageOf([createResult({ quiz: quizId, quizOwner: ownerId })])
    )
    userRepo.getUsernames
      .mockResolvedValueOnce(['owner'])
      .mockResolvedValueOnce(['student'])
    quizRepo.findById.mockResolvedValueOnce(
      createQuiz({
        id: quizId,
        user: ownerId,
        title: 'Quiz title',
        publishResults: true,
      })
    )

    const { items: fullResults, total } =
      await service.getAllFullResultsForQuiz(quizId, ownerId)
    expect(fullResults).toHaveLength(1)
    expect(total).toEqual(1)

    quizRepo.findById.mockResolvedValueOnce(
      createQuiz({ id: quizId, user: ownerId })
    )
    await expect(
      service.getAllFullResultsForQuiz(quizId, createId())
    ).rejects.toMatchObject({ name: 'PermissionError' })
  })

  it('lists all results for a quiz unpaged, for the quiz owner only', async () => {
    const quizId = createId()
    const ownerId = createId()
    const quiz = createQuiz({ id: quizId, user: ownerId })

    quizRepo.findById.mockResolvedValue(quiz)
    resultRepo.findAllByQuizId.mockResolvedValue([
      createResult({ quiz: quizId, quizOwner: ownerId }),
      createResult({ quiz: quizId, quizOwner: ownerId }),
    ])
    userRepo.getUsernames.mockResolvedValue(['name'])

    const full = await service.listFullResultsForQuiz(quizId, ownerId)
    expect(full).toHaveLength(2)
    expect(full[0]).toHaveProperty('answers')

    const listings = await service.listResultListingForQuiz(quizId, ownerId)
    expect(listings).toHaveLength(2)
    expect(listings[0]).not.toHaveProperty('answers')
    expect(resultRepo.findPageByQuizId).not.toHaveBeenCalled()

    await expect(
      service.listFullResultsForQuiz(quizId, createId())
    ).rejects.toMatchObject({ name: 'PermissionError' })
    await expect(
      service.listResultListingForQuiz(quizId, createId())
    ).rejects.toMatchObject({ name: 'PermissionError' })
  })

  it('returns validation error when userId is invalid in createResult', async () => {
    const [id, errors] = await service.createResult([], 'bad-id', createId())

    expect(id).toBeNull()
    expect(errors).toEqual([
      {
        field: 'userId',
        message: 'userId does not represent a valid id',
        value: 'bad-id',
      },
    ])
    expect(quizRepo.findById).not.toHaveBeenCalled()
  })

  it('throws typed errors from createResult when quiz is missing or forbidden', async () => {
    const userId = createId()
    const quizId = createId()

    quizRepo.findById.mockResolvedValueOnce(null)
    await expect(
      service.createResult([], userId, quizId)
    ).rejects.toMatchObject({
      name: 'NotFoundError',
    })

    quizRepo.findById.mockResolvedValueOnce(
      createQuiz({
        id: quizId,
        isPublic: false,
        allowedUsers: [],
        user: createId(),
      })
    )
    await expect(
      service.createResult([], userId, quizId)
    ).rejects.toMatchObject({ name: 'PermissionError' })
  })

  it('throws invariant errors for dangling result references', async () => {
    const quizId = createId()
    const ownerId = createId()
    const userId = createId()
    const result = createResult({
      quiz: quizId,
      quizOwner: ownerId,
      user: userId,
    })

    resultRepo.findPageByUserId.mockResolvedValueOnce(pageOf([result]))
    userRepo.getUsernames
      .mockResolvedValueOnce(['owner'])
      .mockResolvedValueOnce(['student'])
    quizRepo.findById.mockResolvedValueOnce(null)

    await expect(
      service.getAllResultsByUserAsListing(userId, userId)
    ).rejects.toMatchObject({
      name: 'ServiceInvariantError',
    })
  })

  it('returns validation errors for expired quiz, duplicate response, and mismatched answer length', async () => {
    const userId = createId()
    const quizId = createId()

    const expiredQuiz = createQuiz({
      id: quizId,
      user: userId,
      expiration: new Date(Date.now() - 60_000).toISOString(),
      allowMultipleResponses: true,
      questions: [createQuestion()],
    })
    quizRepo.findById.mockResolvedValueOnce(expiredQuiz)

    const [expiredId, expiredErrors] = await service.createResult(
      [{ type: 'MultipleChoice', choice: 0 }],
      userId,
      quizId
    )
    expect(expiredId).toBeNull()
    expect(expiredErrors[0].field).toEqual('expiration')

    const duplicateResultId = createId()
    const duplicateQuiz = createQuiz({
      id: quizId,
      user: userId,
      allowMultipleResponses: false,
      expiration: new Date(Date.now() + 60_000).toISOString(),
      questions: [createQuestion()],
    })
    quizRepo.findById.mockResolvedValueOnce(duplicateQuiz)
    resultRepo.findByUserAndQuizId.mockResolvedValueOnce(
      createResult({ id: duplicateResultId, user: userId, quiz: quizId })
    )

    const [duplicateId, duplicateErrors] = await service.createResult(
      [{ type: 'MultipleChoice', choice: 0 }],
      userId,
      quizId
    )
    expect(duplicateId).toBeNull()
    expect(duplicateErrors).toEqual([
      {
        message: 'You already responded to this quiz.',
      },
    ])

    const lengthMismatchQuiz = createQuiz({
      id: quizId,
      user: userId,
      allowMultipleResponses: true,
      expiration: new Date(Date.now() + 60_000).toISOString(),
      questions: [createQuestion(), createQuestion()],
    })
    quizRepo.findById.mockResolvedValueOnce(lengthMismatchQuiz)

    const [mismatchId, mismatchErrors] = await service.createResult(
      [{ type: 'MultipleChoice', choice: 0 }],
      userId,
      quizId
    )
    expect(mismatchId).toBeNull()
    expect(mismatchErrors[0]).toMatchObject({
      field: 'answers',
      expected: 2,
      value: 1,
    })
  })

  it('grades and persists result for valid answers', async () => {
    const userId = createId()
    const quizId = createId()
    const ownerId = createId()
    const newResultId = createId()

    const quiz = createQuiz({
      id: quizId,
      user: ownerId,
      expiration: new Date(Date.now() + 60_000).toISOString(),
      showCorrectAnswers: true,
      allowMultipleResponses: true,
      questions: [createQuestion()],
    })

    quizRepo.findById.mockResolvedValue(quiz)
    resultRepo.insert.mockResolvedValue(
      createResult({ id: newResultId, user: userId, quiz: quizId })
    )

    const answers: Answer[] = [{ type: 'MultipleChoice', choice: 0 }]

    const [resultId, errors] = await service.createResult(
      answers,
      userId,
      quizId
    )

    expect(resultId).toEqual(newResultId)
    expect(errors).toEqual([])
    expect(resultRepo.insert).toHaveBeenCalledTimes(1)
  })
})
