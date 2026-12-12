import { Answer } from 'domain/results/answertypes'
import ResultService from './result-service'
import {
  ResultNames,
  toResultListingResponse,
  toResultResponse,
} from 'application/results/dto/result'
import {
  createQuizRepoMock,
  createResultRepoMock,
  QuizRepoMock,
  ResultRepoMock,
} from '@test-helpers/repo-mocks'
import {
  createResultQueriesMock,
  pageOf,
  ResultQueriesMock,
} from '@test-helpers/query-mocks'
import {
  createResult,
  createQuiz,
  createQuestion,
  createId,
} from '@test-helpers/factories'

const names: ResultNames = {
  username: 'student',
  quizTitle: 'Quiz title',
  ownerUsername: 'owner',
}

describe('ResultService', () => {
  let quizRepo: QuizRepoMock
  let resultRepo: ResultRepoMock
  let resultQueries: ResultQueriesMock
  let service: ResultService

  beforeEach(() => {
    quizRepo = createQuizRepoMock()
    resultRepo = createResultRepoMock()
    resultQueries = createResultQueriesMock()

    service = new ResultService(quizRepo, resultRepo, resultQueries)
  })

  it('returns pages of results for a quiz to the quiz owner only', async () => {
    const quizId = createId()
    const ownerId = createId()
    const opts = { page: 1, limit: 5 }
    const result = createResult({ quiz: quizId, quizOwner: ownerId })
    const full = pageOf([toResultResponse(result, names)])
    const listings = pageOf([toResultListingResponse(result, names)])

    quizRepo.findById.mockResolvedValue(
      createQuiz({ id: quizId, user: ownerId })
    )
    resultQueries.findFullPageByQuiz.mockResolvedValue(full)
    resultQueries.findListingPageByQuiz.mockResolvedValue(listings)

    await expect(
      service.getAllFullResultsForQuiz(quizId, ownerId, opts)
    ).resolves.toEqual(full)
    expect(resultQueries.findFullPageByQuiz).toHaveBeenCalledWith(quizId, opts)
    await expect(
      service.getAllResultListingForQuiz(quizId, ownerId, opts)
    ).resolves.toEqual(listings)

    await expect(
      service.getAllFullResultsForQuiz(quizId, createId())
    ).rejects.toMatchObject({ name: 'PermissionError' })

    quizRepo.findById.mockResolvedValueOnce(null)
    await expect(
      service.getAllResultListingForQuiz(quizId, ownerId)
    ).rejects.toMatchObject({ name: 'NotFoundError' })
  })

  it('lists all results for a quiz unpaged, for the quiz owner only', async () => {
    const quizId = createId()
    const ownerId = createId()
    const results = [
      createResult({ quiz: quizId, quizOwner: ownerId }),
      createResult({ quiz: quizId, quizOwner: ownerId }),
    ]

    quizRepo.findById.mockResolvedValue(
      createQuiz({ id: quizId, user: ownerId })
    )
    resultQueries.findFullByQuiz.mockResolvedValue(
      results.map((r) => toResultResponse(r, names))
    )
    resultQueries.findListingsByQuiz.mockResolvedValue(
      results.map((r) => toResultListingResponse(r, names))
    )

    await expect(
      service.listFullResultsForQuiz(quizId, ownerId)
    ).resolves.toHaveLength(2)
    await expect(
      service.listResultListingForQuiz(quizId, ownerId)
    ).resolves.toHaveLength(2)
    expect(resultQueries.findFullPageByQuiz).not.toHaveBeenCalled()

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
    expect(resultRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        user: userId,
        quiz: quizId,
        quizOwner: ownerId,
      })
    )
  })
})
