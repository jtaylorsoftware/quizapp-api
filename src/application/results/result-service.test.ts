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

  it('throws typed errors for expired quiz, duplicate response, and mismatched answers', async () => {
    const userId = createId()
    const quizId = createId()

    const expiredQuiz = createQuiz({
      id: quizId,
      user: userId,
      expiration: new Date(Date.now() - 60_000),
      allowMultipleResponses: true,
      questions: [createQuestion()],
    })
    quizRepo.findById.mockResolvedValueOnce(expiredQuiz)

    await expect(
      service.createResult(
        [{ type: 'MultipleChoice', choice: 0 }],
        userId,
        quizId
      )
    ).rejects.toMatchObject({
      name: 'ExpiredError',
      errors: [{ message: 'Quiz has expired' }],
    })

    const duplicateResultId = createId()
    const duplicateQuiz = createQuiz({
      id: quizId,
      user: userId,
      allowMultipleResponses: false,
      expiration: new Date(Date.now() + 60_000),
      questions: [createQuestion()],
    })
    quizRepo.findById.mockResolvedValueOnce(duplicateQuiz)
    resultRepo.findByUserAndQuizId.mockResolvedValueOnce(
      createResult({ id: duplicateResultId, user: userId, quiz: quizId })
    )

    await expect(
      service.createResult(
        [{ type: 'MultipleChoice', choice: 0 }],
        userId,
        quizId
      )
    ).rejects.toMatchObject({
      name: 'ConflictError',
      errors: [{ message: 'You already responded to this quiz.' }],
    })

    const lengthMismatchQuiz = createQuiz({
      id: quizId,
      user: userId,
      allowMultipleResponses: true,
      expiration: new Date(Date.now() + 60_000),
      questions: [createQuestion(), createQuestion()],
    })
    quizRepo.findById.mockResolvedValueOnce(lengthMismatchQuiz)

    await expect(
      service.createResult(
        [{ type: 'MultipleChoice', choice: 0 }],
        userId,
        quizId
      )
    ).rejects.toMatchObject({
      name: 'DomainValidationError',
      errors: [{ field: 'answers', expected: 2, value: 1 }],
    })

    // Every answer that can't be graded is reported, with its index
    quizRepo.findById.mockResolvedValueOnce(lengthMismatchQuiz)
    await expect(
      service.createResult(
        [
          { type: 'MultipleChoice', choice: 99 },
          { type: 'FillIn', answer: 'text' },
        ],
        userId,
        quizId
      )
    ).rejects.toMatchObject({
      name: 'DomainValidationError',
      errors: [
        { field: 'answers', index: 0, value: 99 },
        { field: 'answers', index: 1, value: 'FillIn' },
      ],
    })
    expect(resultRepo.insert).not.toHaveBeenCalled()
  })

  it('grades and persists result for valid answers', async () => {
    const userId = createId()
    const quizId = createId()
    const ownerId = createId()
    const newResultId = createId()

    const quiz = createQuiz({
      id: quizId,
      user: ownerId,
      expiration: new Date(Date.now() + 60_000),
      showCorrectAnswers: true,
      allowMultipleResponses: true,
      questions: [createQuestion()],
    })

    quizRepo.findById.mockResolvedValue(quiz)
    resultRepo.insert.mockResolvedValue(
      createResult({ id: newResultId, user: userId, quiz: quizId })
    )

    const answers: Answer[] = [{ type: 'MultipleChoice', choice: 0 }]

    const resultId = await service.createResult(answers, userId, quizId)

    expect(resultId).toEqual(newResultId)
    expect(resultRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        user: userId,
        quiz: quizId,
        quizOwner: ownerId,
      })
    )
  })

  it.each([
    // Adding 1/10 ten times gives 0.9999999999999999
    [10, 10, 1],
    [10, 3, 0.3],
    [3, 2, 2 / 3],
    [4, 0, 0],
  ])(
    'scores %p questions with %p correct as exactly %p',
    async (questionCount, correctCount, score) => {
      const quiz = createQuiz({
        allowMultipleResponses: true,
        questions: Array.from({ length: questionCount }, createQuestion),
      })
      quizRepo.findById.mockResolvedValue(quiz)
      resultRepo.insert.mockResolvedValue(createResult())

      // createQuestion's correct answer is choice 0
      const answers: Answer[] = Array.from(
        { length: questionCount },
        (_, i) => ({
          type: 'MultipleChoice',
          choice: i < correctCount ? 0 : 1,
        })
      )
      await service.createResult(answers, createId(), quiz.id)

      expect(resultRepo.insert).toHaveBeenCalledWith(
        expect.objectContaining({ score })
      )
    }
  )
})
