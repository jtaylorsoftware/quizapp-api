import { ObjectId, WithId } from 'mongodb'
import { Answer } from 'models/answertypes'
import { MultipleChoiceQuestion } from 'models/questiontypes'
import Quiz from 'models/quiz'
import Result from 'models/result'
import ResultServiceV2 from './result'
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
    text: 'Question',
    correctAnswer: 0,
    answers: [{ text: 'A' }, { text: 'B' }],
  }
}

function createQuizEntity(overrides?: Partial<WithId<Quiz>>): WithId<Quiz> {
  const quiz = new Quiz(
    new ObjectId(),
    'Quiz title',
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

function createResultEntity(
  overrides?: Partial<WithId<Result>>
): WithId<Result> {
  const result = new Result(
    new ObjectId(),
    new ObjectId(),
    new ObjectId(),
    [],
    1
  ) as WithId<Result>
  result._id = new ObjectId()

  return {
    ...result,
    ...overrides,
  }
}

describe('ResultServiceV2', () => {
  let quizRepo: QuizRepoMock
  let resultRepo: ResultRepoMock
  let userRepo: UserRepoMock
  let service: ResultServiceV2

  beforeEach(() => {
    quizRepo = createQuizRepoMock()
    resultRepo = createResultRepoMock()
    userRepo = createUserRepoMock()

    service = new ResultServiceV2(quizRepo, resultRepo, userRepo)
  })

  it('returns listing with redacted score/answers when quiz results are unpublished', async () => {
    const quizId = new ObjectId()
    const ownerId = new ObjectId()
    const userId = new ObjectId()
    const result = createResultEntity({
      quiz: quizId,
      quizOwner: ownerId,
      user: userId,
      answers: [{ type: 'MultipleChoice', choice: 0, isCorrect: true }],
      score: 1,
    })

    resultRepo.findByUserId.mockResolvedValue([result])
    userRepo.getUsernames
      .mockResolvedValueOnce(['owner'])
      .mockResolvedValueOnce(['student'])
    quizRepo.findById.mockResolvedValue(
      createQuizEntity({
        _id: quizId,
        user: ownerId,
        title: 'Quiz title',
        publishResults: false,
      })
    )

    const listings = await service.getAllResultsByUserAsListing(
      userId.toString(),
      userId.toString()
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

  it('throws on forbidden access when requesting another users result', async () => {
    const quizId = new ObjectId()
    const ownerId = new ObjectId()
    const userId = new ObjectId()

    resultRepo.findByUserAndQuizId.mockResolvedValue(
      createResultEntity({ quiz: quizId, quizOwner: ownerId, user: userId })
    )

    await expect(
      service.getFullUserResultForQuiz(
        userId.toString(),
        quizId.toString(),
        new ObjectId().toString()
      )
    ).rejects.toMatchObject({ name: 'PermissionError' })
  })

  it('returns full results for quiz owner only', async () => {
    const quizId = new ObjectId()
    const ownerId = new ObjectId()

    quizRepo.findById.mockResolvedValueOnce(
      createQuizEntity({ _id: quizId, user: ownerId, publishResults: true })
    )
    resultRepo.findAllByQuizId.mockResolvedValueOnce([
      createResultEntity({ quiz: quizId, quizOwner: ownerId }),
    ])
    userRepo.getUsernames
      .mockResolvedValueOnce(['owner'])
      .mockResolvedValueOnce(['student'])
    quizRepo.findById.mockResolvedValueOnce(
      createQuizEntity({
        _id: quizId,
        user: ownerId,
        title: 'Quiz title',
        publishResults: true,
      })
    )

    const fullResults = await service.getAllFullResultsForQuiz(
      quizId.toString(),
      ownerId.toString()
    )
    expect(fullResults).toHaveLength(1)

    quizRepo.findById.mockResolvedValueOnce(
      createQuizEntity({ _id: quizId, user: ownerId })
    )
    await expect(
      service.getAllFullResultsForQuiz(
        quizId.toString(),
        new ObjectId().toString()
      )
    ).rejects.toMatchObject({ name: 'PermissionError' })
  })

  it('returns validation error when userId is invalid in createResult', async () => {
    const [id, errors] = await service.createResult(
      [],
      'bad-id',
      new ObjectId().toString()
    )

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
    const userId = new ObjectId().toString()
    const quizId = new ObjectId().toString()

    quizRepo.findById.mockResolvedValueOnce(null)
    await expect(
      service.createResult([], userId, quizId)
    ).rejects.toMatchObject({
      name: 'NotFoundError',
    })

    quizRepo.findById.mockResolvedValueOnce(
      createQuizEntity({
        _id: new ObjectId(quizId),
        isPublic: false,
        allowedUsers: [],
        user: new ObjectId(),
      })
    )
    await expect(
      service.createResult([], userId, quizId)
    ).rejects.toMatchObject({ name: 'PermissionError' })
  })

  it('throws invariant errors for dangling result references', async () => {
    const quizId = new ObjectId()
    const ownerId = new ObjectId()
    const userId = new ObjectId()
    const result = createResultEntity({
      quiz: quizId,
      quizOwner: ownerId,
      user: userId,
    })

    resultRepo.findByUserId.mockResolvedValueOnce([result])
    userRepo.getUsernames
      .mockResolvedValueOnce(['owner'])
      .mockResolvedValueOnce(['student'])
    quizRepo.findById.mockResolvedValueOnce(null)

    await expect(
      service.getAllResultsByUserAsListing(userId.toString(), userId.toString())
    ).rejects.toMatchObject({
      name: 'ServiceInvariantError',
    })
  })

  it('returns validation errors for expired quiz, duplicate response, and mismatched answer length', async () => {
    const userId = new ObjectId()
    const quizId = new ObjectId()

    const expiredQuiz = createQuizEntity({
      _id: quizId,
      user: userId,
      expiration: new Date(Date.now() - 60_000).toISOString(),
      allowMultipleResponses: true,
      questions: [createQuestion()],
    })
    quizRepo.findById.mockResolvedValueOnce(expiredQuiz)

    const [expiredId, expiredErrors] = await service.createResult(
      [{ type: 'MultipleChoice', choice: 0 }],
      userId.toString(),
      quizId.toString()
    )
    expect(expiredId).toBeNull()
    expect(expiredErrors[0].field).toEqual('expiration')

    const duplicateResultId = new ObjectId()
    const duplicateQuiz = createQuizEntity({
      _id: quizId,
      user: userId,
      allowMultipleResponses: false,
      expiration: new Date(Date.now() + 60_000).toISOString(),
      results: [duplicateResultId],
      questions: [createQuestion()],
    })
    quizRepo.findById.mockResolvedValueOnce(duplicateQuiz)
    resultRepo.findById.mockResolvedValueOnce(
      createResultEntity({ _id: duplicateResultId, user: userId, quiz: quizId })
    )

    const [duplicateId, duplicateErrors] = await service.createResult(
      [{ type: 'MultipleChoice', choice: 0 }],
      userId.toString(),
      quizId.toString()
    )
    expect(duplicateId).toBeNull()
    expect(duplicateErrors).toEqual([
      {
        message: 'You already responded to this quiz.',
      },
    ])

    const lengthMismatchQuiz = createQuizEntity({
      _id: quizId,
      user: userId,
      allowMultipleResponses: true,
      expiration: new Date(Date.now() + 60_000).toISOString(),
      questions: [createQuestion(), createQuestion()],
    })
    quizRepo.findById.mockResolvedValueOnce(lengthMismatchQuiz)

    const [mismatchId, mismatchErrors] = await service.createResult(
      [{ type: 'MultipleChoice', choice: 0 }],
      userId.toString(),
      quizId.toString()
    )
    expect(mismatchId).toBeNull()
    expect(mismatchErrors[0]).toMatchObject({
      field: 'answers',
      expected: 2,
      value: 1,
    })
  })

  it('grades and persists result for valid answers', async () => {
    const userId = new ObjectId()
    const quizId = new ObjectId()
    const ownerId = new ObjectId()
    const newResultId = new ObjectId()

    const quiz = createQuizEntity({
      _id: quizId,
      user: ownerId,
      expiration: new Date(Date.now() + 60_000).toISOString(),
      showCorrectAnswers: true,
      allowMultipleResponses: true,
      questions: [createQuestion()],
      results: [],
    })

    quizRepo.findById.mockResolvedValue(quiz)
    resultRepo.insert.mockResolvedValue(newResultId)

    const answers: Answer[] = [{ type: 'MultipleChoice', choice: 0 }]

    const [resultId, errors] = await service.createResult(
      answers,
      userId.toString(),
      quizId.toString()
    )

    expect(resultId).toEqual(newResultId)
    expect(errors).toEqual([])
    expect(resultRepo.insert).toHaveBeenCalledTimes(1)
    expect(userRepo.addResult).toHaveBeenCalledWith(
      userId.toString(),
      newResultId
    )
    expect(quizRepo.addResult).toHaveBeenCalledWith(quizId, newResultId)
  })
})
