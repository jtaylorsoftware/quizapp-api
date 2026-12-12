import { IQuizQueryService } from 'application/quizzes/quiz-query-service'
import { IResultQueryService } from 'application/results/result-query-service'

export type QuizQueriesMock = jest.Mocked<IQuizQueryService>
export type ResultQueriesMock = jest.Mocked<IResultQueryService>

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

export function createResultQueriesMock(): ResultQueriesMock {
  return {
    findListingByUserAndQuiz: jest.fn(),
    findFullByUserAndQuiz: jest.fn(),
    findListingPageByUser: jest.fn(),
    findFullPageByUser: jest.fn(),
    findListingsByUser: jest.fn(),
    findFullByUser: jest.fn(),
    findListingPageByQuiz: jest.fn(),
    findFullPageByQuiz: jest.fn(),
    findListingsByQuiz: jest.fn(),
    findFullByQuiz: jest.fn(),
  }
}
