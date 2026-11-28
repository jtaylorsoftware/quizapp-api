import Result from 'models/result'
import Quiz from 'models/quiz'
import User from 'models/user'
import { WithId, ObjectId } from 'mongodb'
import { MultipleChoiceQuestion } from 'models/questiontypes'

export function createQuestion(): MultipleChoiceQuestion {
  return {
    type: 'MultipleChoice',
    text: 'Q1',
    correctAnswer: 0,
    answers: [{ text: 'A' }, { text: 'B' }],
  }
}

export function createQuizEntity(overrides?: Partial<Quiz>): WithId<Quiz> {
  const quiz = new Quiz(
    new ObjectId(),
    'Quiz',
    new Date(Date.now() + 60_000).toISOString(),
    true,
    [createQuestion()]
  ) as WithId<Quiz>

  quiz._id = new ObjectId()

  return {
    ...quiz,
    ...overrides,
  }
}

export function createResultEntity(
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

export function createStoredUser(
  overrides?: Partial<WithId<User>>
): WithId<User> {
  const user = new User(
    'alice',
    'alice@example.com',
    'hashed',
    'teacher'
  ) as WithId<User>
  user._id = new ObjectId()
  return {
    ...user,
    ...overrides,
  }
}
