import { ObjectId, WithId } from 'mongodb'
import Quiz from 'models/quiz'
import { Question } from 'models/questiontypes'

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
  _id: string
  date: string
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
 * The full format for a quiz in v2. Same as {@link QuizResponse} plus the ids
 * of the quiz's results.
 */
export interface QuizResponseV2 extends QuizResponse {
  /** Ids of the results submitted for the quiz, oldest first. */
  results: string[]
}

/**
 * A quiz as a form for users to answer. Correct answers and settings that only
 * matter to the owner are left out.
 */
export interface QuizFormResponse {
  _id: string
  date: string
  /** Username of the quiz owner. */
  user: string
  title: string
  expiration: string
  publishResults: boolean
  questions: FormQuestionDto[]
}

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
  quiz: WithId<Quiz>,
  resultsCount: number
): QuizListingResponse {
  return {
    _id: quiz._id.toHexString(),
    date: quiz.date,
    user: quiz.user.toHexString(),
    title: quiz.title,
    expiration: quiz.expiration,
    isPublic: quiz.isPublic,
    showCorrectAnswers: quiz.showCorrectAnswers,
    allowMultipleResponses: quiz.allowMultipleResponses,
    publishResults: quiz.publishResults,
    resultsCount,
    questionCount: quiz.questions.length,
  }
}

export function toQuizResponse(
  quiz: WithId<Quiz>,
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
  quiz: WithId<Quiz>,
  ownerUsername: string
): QuizFormResponse {
  return {
    _id: quiz._id.toHexString(),
    date: quiz.date,
    user: ownerUsername,
    title: quiz.title,
    expiration: quiz.expiration,
    publishResults: quiz.publishResults,
    questions: quiz.questions.map(toFormQuestionDto),
  }
}

export function toQuizResponseV2(
  quiz: QuizResponse,
  resultIds: ObjectId[]
): QuizResponseV2 {
  return {
    ...quiz,
    results: resultIds.map((id) => id.toHexString()),
  }
}
