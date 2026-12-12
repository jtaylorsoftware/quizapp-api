import { IQuizQueryService } from 'application/quizzes/quiz-query-service'

export type QuizQueriesMock = jest.Mocked<IQuizQueryService>

export function createQuizQueriesMock(): QuizQueriesMock {
  return {
    findListingById: jest.fn(),
    findFullById: jest.fn(),
    findFormById: jest.fn(),
    findListingPageByUser: jest.fn(),
    findFullPageByUser: jest.fn(),
    findListingsByUser: jest.fn(),
    findFullByUser: jest.fn(),
    findResultIds: jest.fn(),
  }
}
