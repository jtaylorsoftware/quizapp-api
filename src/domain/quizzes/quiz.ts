import { Question } from './questiontypes'
import { IdType } from 'domain/common/entity-id'

/**
 * Questions that a teacher sets for users to answer until it expires. Each set
 * of answers is graded into a {@link Result}.
 */
export default interface Quiz {
  /** Uniquely identifies the quiz; set once it is saved. */
  readonly id?: IdType
  /** When the quiz was created; set once it is saved. */
  readonly createdAt?: Date
  /** When the quiz was last changed; set once it is saved, and on every update. */
  readonly updatedAt?: Date
  /** ID of owner. */
  readonly user: IdType
  readonly title: string
  /** When the quiz stops accepting answers. */
  readonly expiration: Date
  /** Can anyone with link view quiz. */
  readonly isPublic: boolean
  /** The questions to answer, including their correct answers. */
  readonly questions: readonly Question[]
  /** IDs of users allowed to take a private quiz. */
  readonly allowedUsers: readonly IdType[]
  /** Should results contain the correct answers. */
  readonly showCorrectAnswers: boolean
  /** Can a user submit more than one result for the quiz. */
  readonly allowMultipleResponses: boolean
  /** Should results be accessible to users. */
  readonly publishResults: boolean
}

/**
 * Whether `expiration` is a valid date and time in the future.
 */
export function isValidExpiration(expiration: Date) {
  return expiration.getTime() > Date.now()
}
