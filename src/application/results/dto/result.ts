import Result from 'domain/results/result'
import Saved from 'domain/common/saved'
import { ResponseV2 } from 'application/common/dto'
import { GradedAnswer } from 'domain/results/answertypes'

// ---- Requests ----

export interface MultipleChoiceAnswerDto {
  type: 'MultipleChoice'
  /** Index of the chosen answer. */
  choice: number
}

export interface FillInAnswerDto {
  type: 'FillIn'
  /** The answer text. */
  answer: string
}

/**
 * An ungraded answer to one quiz question.
 */
export type AnswerDto = MultipleChoiceAnswerDto | FillInAnswerDto

/**
 * Body of `POST /results?quiz=<id>`.
 */
export interface SubmitResultRequest {
  /** One answer per quiz question, in question order. */
  answers: AnswerDto[]
}

// ---- Responses ----

export interface GradedMultipleChoiceAnswerDto {
  type: 'MultipleChoice'
  choice: number
  /** Present only if the quiz shows correct answers. */
  correctAnswer?: number
  isCorrect?: boolean
}

export interface GradedFillInAnswerDto {
  type: 'FillIn'
  answer: string
  /** Present only if the quiz shows correct answers. */
  correctAnswer?: string
  isCorrect?: boolean
}

export type GradedAnswerDto =
  GradedMultipleChoiceAnswerDto | GradedFillInAnswerDto

/**
 * A brief format for a quiz result, without the graded answers.
 */
export interface ResultListingResponse {
  id: string
  createdAt: string
  /** Id of the user who submitted the result. */
  user: string
  /** Id of the quiz the result is for. */
  quiz: string
  /** Id of the quiz owner. */
  quizOwner: string
  /** Left out when the quiz's results aren't published to the viewer. */
  score?: number
  username: string
  quizTitle: string
  ownerUsername: string
}

/**
 * The full format for a quiz result, including the graded answers.
 */
export interface ResultResponse extends ResultListingResponse {
  /** Left out when the quiz's results aren't published to the viewer. */
  answers?: GradedAnswerDto[]
}

/**
 * All results for a quiz, returned by `GET /api/v2/results?quiz=<id>`. v3
 * returns a page instead.
 */
export interface QuizResultsResponseV2 {
  results: ResultResponseV2[] | ResultListingResponseV2[]
}

/**
 * A result listing in v2: {@link ResultListingResponse} with its id as `_id`
 * and its `createdAt` as `date`.
 */
export type ResultListingResponseV2 = ResponseV2<ResultListingResponse>

/**
 * A full result in v2: {@link ResultResponse} with its id as `_id` and its
 * `createdAt` as `date`.
 */
export type ResultResponseV2 = ResponseV2<ResultResponse>

// ---- Converters ----

/**
 * Names looked up from the ids a result references.
 */
export interface ResultNames {
  username: string
  quizTitle: string
  ownerUsername: string
}

export interface ResultConvertOptions {
  /** Leave out the score and answers, for results that aren't published to the viewer. */
  redact?: boolean
}

export function toGradedAnswerDto(answer: GradedAnswer): GradedAnswerDto {
  switch (answer.type) {
    case 'MultipleChoice':
      return {
        type: 'MultipleChoice',
        choice: answer.choice,
        ...(answer.correctAnswer !== undefined && {
          correctAnswer: answer.correctAnswer,
        }),
        ...(answer.isCorrect !== undefined && { isCorrect: answer.isCorrect }),
      }
    case 'FillIn':
      return {
        type: 'FillIn',
        answer: answer.answer,
        ...(answer.correctAnswer !== undefined && {
          correctAnswer: answer.correctAnswer,
        }),
        ...(answer.isCorrect !== undefined && { isCorrect: answer.isCorrect }),
      }
  }
}

export function toResultListingResponse(
  result: Saved<Result>,
  names: ResultNames,
  { redact = false }: ResultConvertOptions = {}
): ResultListingResponse {
  return {
    id: result.id,
    createdAt: result.createdAt.toISOString(),
    user: result.user,
    quiz: result.quiz,
    quizOwner: result.quizOwner,
    ...(!redact && result.score !== undefined && { score: result.score }),
    username: names.username,
    quizTitle: names.quizTitle,
    ownerUsername: names.ownerUsername,
  }
}

export function toResultResponse(
  result: Saved<Result>,
  names: ResultNames,
  options: ResultConvertOptions = {}
): ResultResponse {
  return {
    ...toResultListingResponse(result, names, options),
    ...(!options.redact &&
      result.answers !== undefined && {
        answers: result.answers.map(toGradedAnswerDto),
      }),
  }
}
