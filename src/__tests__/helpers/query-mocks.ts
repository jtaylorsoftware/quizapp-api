import { IQuizQueryService } from 'application/quizzes/quiz-query-service'
import { IResultQueryService } from 'application/results/result-query-service'
import { Page } from 'application/common/paging'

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
    findListingPageByUserAndQuizOwner: jest.fn(),
    findFullPageByUserAndQuizOwner: jest.fn(),
    findListingsByUser: jest.fn(),
    findFullByUser: jest.fn(),
    findListingPageByQuiz: jest.fn(),
    findFullPageByQuiz: jest.fn(),
    findListingsByQuiz: jest.fn(),
    findFullByQuiz: jest.fn(),
  }
}

/**
 * Wraps `items` in a single {@link Page} for mocking paged query methods.
 */
export function pageOf<T>(items: T[]): Page<T> {
  return { items, total: items.length, page: 1, limit: 20 }
}
