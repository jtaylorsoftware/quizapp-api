import Quiz from 'domain/quizzes/quiz'
import Saved from 'domain/common/saved'
import { ResponseV2, toResponseV2 } from 'application/common/dto'
import { Question } from 'domain/quizzes/questiontypes'

// ---- Questions ----

export interface MultipleChoiceQuestionDto {
  type: 'MultipleChoice'
  text: string
  /** Index of the correct answer in `answers`. */
  correctAnswer: number
  answers: { text: string }[]
}

export interface FillInQuestionDto {
  type: 'FillIn'
  text: string
  /** The exact text of the correct answer. */
  correctAnswer: string
}

/**
 * A quiz question as sent by and to the quiz owner, including its correct answer.
 */
export type QuestionDto = MultipleChoiceQuestionDto | FillInQuestionDto

/**
 * A multiple-choice question in a quiz form, without its correct answer.
 */
export interface MultipleChoiceFormQuestionDto {
  type: 'MultipleChoice'
  text: string
  answers: { text: string }[]
}

/**
 * A fill-in question in a quiz form, without its correct answer.
 */
export interface FillInFormQuestionDto {
  type: 'FillIn'
  text: string
}

/**
 * A quiz question as shown to users answering the quiz.
 */
export type FormQuestionDto =
  MultipleChoiceFormQuestionDto | FillInFormQuestionDto

// ---- Requests ----

/**
 * Body of `POST /quizzes`.
 */
export interface CreateQuizRequest {
  title: string
  /** ISO-8601 date-time in the future. */
  expiration: string
  isPublic: boolean
  questions: QuestionDto[]
  /** Usernames of users allowed to take a private quiz. */
  allowedUsers?: string[]
  showCorrectAnswers?: boolean
  allowMultipleResponses?: boolean
  publishResults?: boolean
}

/**
 * Body of `PUT /quizzes/:id/edit`.
 */
export interface EditQuizRequest {
  title: string
  /** ISO-8601 date-time; must be in the future if changed. */
  expiration: string
  isPublic: boolean
  publishResults: boolean
  questions: QuestionDto[]
  /** Usernames of users allowed to take a private quiz. */
  allowedUsers?: string[]
}

// ---- Responses ----

/**
 * A brief format for a quiz that summarizes its questions and results.
 */
export interface QuizListingResponse {
  id: string
  createdAt: string
  /** Id of the quiz owner. */
  user: string
  title: string
  expiration: string
  isPublic: boolean
  showCorrectAnswers: boolean
  allowMultipleResponses: boolean
  publishResults: boolean
  resultsCount: number
  questionCount: number
}

/**
 * The full format for a quiz, for its owner.
 */
export interface QuizResponse extends QuizListingResponse {
  questions: QuestionDto[]
  /** Usernames of users allowed to take a private quiz. */
  allowedUsers: string[]
}

/**
 * The listing format for a quiz in v2: {@link QuizListingResponse} with its id
 * as `_id` and its `createdAt` as `date`.
 */
export type QuizListingResponseV2 = ResponseV2<QuizListingResponse>

/**
 * The full format for a quiz in v2: {@link QuizResponse} with its id as `_id`
 * and its `createdAt` as `date`, plus the ids of the quiz's results.
 */
export type QuizResponseV2 = ResponseV2<QuizResponse> & {
  /** Ids of the results submitted for the quiz, oldest first. */
  results: string[]
}

/**
 * A quiz as a form for users to answer. Correct answers and settings that only
 * matter to the owner are left out.
 */
export interface QuizFormResponse {
  id: string
  createdAt: string
  /** Username of the quiz owner. */
  user: string
  title: string
  expiration: string
  publishResults: boolean
  questions: FormQuestionDto[]
}

/**
 * A quiz form in v2: {@link QuizFormResponse} with its id as `_id` and its
 * `createdAt` as `date`.
 */
export type QuizFormResponseV2 = ResponseV2<QuizFormResponse>

// ---- Converters ----

export function toQuestion(question: QuestionDto): Question {
  switch (question.type) {
    case 'MultipleChoice':
      return {
        type: 'MultipleChoice',
        text: question.text,
        correctAnswer: question.correctAnswer,
        answers: question.answers.map((answer) => ({ text: answer.text })),
      }
    case 'FillIn':
      return {
        type: 'FillIn',
        text: question.text,
        correctAnswer: question.correctAnswer,
      }
  }
}

export function toQuestionDto(question: Question): QuestionDto {
  switch (question.type) {
    case 'MultipleChoice':
      return {
        type: 'MultipleChoice',
        text: question.text,
        correctAnswer: question.correctAnswer,
        answers: question.answers.map((answer) => ({ text: answer.text })),
      }
    case 'FillIn':
      return {
        type: 'FillIn',
        text: question.text,
        correctAnswer: question.correctAnswer,
      }
  }
}

export function toFormQuestionDto(question: Question): FormQuestionDto {
  switch (question.type) {
    case 'MultipleChoice':
      return {
        type: 'MultipleChoice',
        text: question.text,
        answers: question.answers.map((answer) => ({ text: answer.text })),
      }
    case 'FillIn':
      return {
        type: 'FillIn',
        text: question.text,
      }
  }
}

export function toQuizListingResponse(
  quiz: Saved<Quiz>,
  resultsCount: number
): QuizListingResponse {
  return {
    id: quiz.id,
    createdAt: quiz.createdAt.toISOString(),
    user: quiz.user,
    title: quiz.title,
    expiration: quiz.expiration.toISOString(),
    isPublic: quiz.isPublic,
    showCorrectAnswers: quiz.showCorrectAnswers,
    allowMultipleResponses: quiz.allowMultipleResponses,
    publishResults: quiz.publishResults,
    resultsCount,
    questionCount: quiz.questions.length,
  }
}

export function toQuizResponse(
  quiz: Saved<Quiz>,
  resultsCount: number,
  allowedUsernames: string[]
): QuizResponse {
  return {
    ...toQuizListingResponse(quiz, resultsCount),
    questions: quiz.questions.map(toQuestionDto),
    allowedUsers: allowedUsernames,
  }
}

export function toQuizFormResponse(
  quiz: Saved<Quiz>,
  ownerUsername: string
): QuizFormResponse {
  return {
    id: quiz.id,
    createdAt: quiz.createdAt.toISOString(),
    user: ownerUsername,
    title: quiz.title,
    expiration: quiz.expiration.toISOString(),
    publishResults: quiz.publishResults,
    questions: quiz.questions.map(toFormQuestionDto),
  }
}

export function toQuizResponseV2(
  quiz: QuizResponse,
  resultIds: string[]
): QuizResponseV2 {
  return {
    ...toResponseV2(quiz),
    results: resultIds,
  }
}
