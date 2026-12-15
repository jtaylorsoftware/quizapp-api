import { GradedAnswer } from './answertypes'
import { IdType } from 'domain/common/entity-id'

/**
 * A user's graded answers to a {@link Quiz}.
 */
export default interface Result {
  /** Uniquely identifies the result; set once it is saved. */
  readonly id?: IdType
  /** When the answers were submitted; set once it is saved. */
  readonly createdAt?: Date
  /** ID of user submitting result. */
  readonly user: IdType
  /** ID of quiz the result is for. */
  readonly quiz: IdType
  /** ID of owner of the quiz. */
  readonly quizOwner: IdType
  /** The user's answers to the quiz, along with grading information for each answer. */
  readonly answers?: readonly GradedAnswer[]
  /** The fraction of answers that are correct, from 0 to 1. */
  readonly score?: number
}
