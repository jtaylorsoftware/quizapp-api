import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { IUserRepository } from 'repositories/user'
import User, { PublicUserView, UserWithoutPassword } from 'models/user'
import { Service } from 'express-di'
import { ObjectId } from 'mongodb'
import { NotFoundError, ValidationError } from 'services/v2/errors'
import { IQuizRepository } from 'repositories/quiz'
import { IResultRepository } from 'repositories/result'
import { Payload } from 'middleware/auth'

export type UserRegistrationData = Omit<
  User,
  '_id' | 'date' | 'quizzes' | 'results'
>

/**
 * Provides user and user auth logic, including managing a user's created
 * quizzes and their quiz results (primarily cleaning up references when
 * the user is deleted).
 */
export abstract class IUserServiceV2 {
  /**
   * Gets a user's data from their id
   */
  abstract getUserById(
    userId: string | ObjectId
  ): Promise<UserWithoutPassword | null>

  /**
   * Gets a {@link PublicUserView user's public data}.
   */
  abstract getPublicUserById(
    userId: string | ObjectId
  ): Promise<PublicUserView | null>

  /**
   * Returns a list of usernames with matching user ids
   */
  abstract getUsernamesFromIds(
    userIds: Array<string | ObjectId>
  ): Promise<string[]>

  /**
   * Returns a list of user ids with matching usernames
   */
  abstract getIdsFromUsernames(usernames: string[]): Promise<ObjectId[]>

  /**
   * Gets user's quizzes
   */
  abstract getUserQuizzes(userId: string | ObjectId): Promise<ObjectId[]>

  /**
   * Gets user's results
   */
  abstract getUserResults(userId: string | ObjectId): Promise<ObjectId[]>

  /**
   * Adds a quiz to user's list of created quizzes
   */
  abstract addQuiz(
    userId: string | ObjectId,
    quizId: string | ObjectId
  ): Promise<void>

  /**
   * Removes a user's quiz
   */
  abstract removeQuiz(
    userId: string | ObjectId,
    quizId: string | ObjectId
  ): Promise<void>

  /**
   * Adds a quiz result to user's results
   */
  abstract addResult(
    userId: string | ObjectId,
    resultId: string | ObjectId
  ): Promise<void>

  /**
   * Removes a user's quiz result
   */
  abstract removeResult(
    userId: string | ObjectId,
    resultId: string | ObjectId
  ): Promise<void>

  /**
   * Authorizes a user, ensuring they exist and present valid credentials.
   *
   * @returns A tuple, where first value is JWT with user id payload if authorized, and
   * the second value being ValidationError if unauthorized.
   */
  abstract authorizeUser(
    username: string,
    password: string
  ): Promise<[string | null, ValidationError | null]>

  /**
   * Updates the user's email.
   *
   * @return tuple containing success status and an ValidationError explaining what
   * went wrong if the call failed.
   */
  abstract changeUserEmail(
    userId: string | ObjectId,
    email: string
  ): Promise<[boolean, ValidationError | null]>

  /**
   * Updates the user's password.
   */
  abstract changeUserPassword(
    userId: string | ObjectId,
    password: string
  ): Promise<void>

  /**
   * Registers a new user.
   *
   * @returns A tuple, where first value is JWT with user id payload if successful, and
   * the second value being array of ValidationError if registration failed.
   */
  abstract registerUser(
    data: UserRegistrationData
  ): Promise<[string | null, ValidationError[] | null]>

  /**
   * Deletes the user and cleans up any data they have ever created, including their
   * quizzes and the results for those quizzes.
   *
   * @throws ServiceError(404) if the user doesn't exist (probably because of duplicate
   * calls to delete in a short timespan).
   */
  abstract deleteUser(userId: string): Promise<void>
}

@Service()
export default class UserServiceV2 extends IUserServiceV2 {
  constructor(
    private userRepo: IUserRepository,
    private quizRepo: IQuizRepository,
    private resultRepo: IResultRepository
  ) {
    super()
  }

  async getUserById(
    userId: string | ObjectId
  ): Promise<UserWithoutPassword | null> {
    const user = await this.userRepo.findById(userId)
    if (user) {
      const { password, ...userData } = user
      return userData
    }
    return null
  }

  async getPublicUserById(
    userId: string | ObjectId
  ): Promise<PublicUserView | null> {
    const user = await this.userRepo.findById(userId)
    if (user) {
      const { email, date, results, password, ...userData } = user
      return userData
    }
    return null
  }

  async getUsernamesFromIds(
    userIds: Array<string | ObjectId>
  ): Promise<string[]> {
    return await this.userRepo.getUsernames(userIds)
  }

  async getIdsFromUsernames(usernames: string[]): Promise<ObjectId[]> {
    return await this.userRepo.getUserIds(usernames)
  }

  async getUserQuizzes(userId: string | ObjectId): Promise<ObjectId[]> {
    const user = <User>await this.userRepo.findById(userId)
    return user.quizzes
  }

  async getUserResults(userId: string | ObjectId): Promise<ObjectId[]> {
    const user = <User>await this.userRepo.findById(userId)
    return user.results
  }

  async addQuiz(
    userId: string | ObjectId,
    quizId: string | ObjectId
  ): Promise<void> {
    await this.userRepo.addQuiz(userId, quizId)
  }

  async removeQuiz(
    userId: string | ObjectId,
    quizId: string | ObjectId
  ): Promise<void> {
    await this.userRepo.removeQuiz(userId, quizId)
  }

  async addResult(
    userId: string | ObjectId,
    resultId: string | ObjectId
  ): Promise<void> {
    await this.userRepo.addResult(userId, resultId)
  }

  async removeResult(
    userId: string | ObjectId,
    resultId: string | ObjectId
  ): Promise<void> {
    await this.userRepo.removeResult(userId, resultId)
  }

  async authorizeUser(
    username: string,
    password: string
  ): Promise<[string | null, ValidationError | null]> {
    // try to find a user with a matching username
    const user = await this.userRepo.findByUsername(username)

    if (!user) {
      return [
        null,
        {
          field: 'username',
          message: 'No matching username found.',
          value: username,
        },
      ]
    } else {
      // check if the password matches the user's password
      const isMatch = await bcrypt.compare(password, user.password)
      if (!isMatch) {
        return [
          null,
          {
            field: 'password',
            message: 'Invalid credentials.',
          },
        ]
      } else {
        // The JWT will contain the user's id, username, and role.
        const payload: Payload = {
          id: user._id.toString(),
          name: user.username,
          role: user.role,
        }

        // use jwt to sign the payload with the secret, expiring in 24 hours
        const token = jwt.sign(payload, process.env.JWT_SECRET as string, {
          expiresIn: '24h',
        })

        return [token, null]
      }
    }
  }

  async changeUserEmail(
    userId: string | ObjectId,
    email: string
  ): Promise<[boolean, ValidationError | null]> {
    const existingUser = await this.userRepo.findByEmail(email)
    if (!existingUser) {
      await this.userRepo.updateEmail(userId, email)
      return [true, null]
    }
    return [
      false,
      {
        field: 'email',
        message: 'Email is already in use.',
        value: email,
      },
    ]
  }

  async changeUserPassword(
    userId: string | ObjectId,
    password: string
  ): Promise<void> {
    const salt = await bcrypt.genSalt(10)
    const encryptedPass = await bcrypt.hash(password, salt)
    await this.userRepo.updatePassword(userId, encryptedPass)
  }

  async registerUser({
    email,
    username,
    password,
    role,
  }: UserRegistrationData): Promise<[string | null, ValidationError[] | null]> {
    const errors: ValidationError[] = []

    // Check if email is already in use
    let existingUser = await this.userRepo.findByEmail(email)
    if (existingUser) {
      errors.push({
        field: 'email',
        message: 'Email is already in use.',
        value: email,
      })
    }

    // Check if username is already in use
    existingUser = await this.userRepo.findByUsername(username)
    if (existingUser) {
      errors.push({
        field: 'username',
        message: 'Username is already in use.',
        value: username,
      })
    }

    // Present user with a JWT on successful registration (no conflicts)
    if (errors.length === 0) {
      let user = new User(username, email, password, role)

      const salt = await bcrypt.genSalt(10)
      user.password = await bcrypt.hash(password, salt)

      const userId = await this.userRepo.insert(user)

      // The JWT will contain the user's id, username, and role.
      const payload: Payload = {
        id: userId.toString(),
        name: user.username,
        role: user.role,
      }

      const token = jwt.sign(payload, process.env.JWT_SECRET as string, {
        expiresIn: '24h',
      })
      return [token, null]
    } else {
      return [null, errors]
    }
  }

  async deleteUser(userId: string): Promise<void> {
    const user = await this.userRepo.findById(userId)
    if (user == null) {
      throw new NotFoundError('User could not be found')
    }

    // Clean up user's results
    await this.resultRepo.deleteByUserId(userId)

    // Clean up users's quizzes completley including results to those quizzes
    // so clients won't find incomplete data
    // TODO - Update models returned to clients such that raw IDs are definitely never
    // returned so we don't have to delete verything
    await this.resultRepo.deleteIfQuizIdIn(user.quizzes)
    await this.quizRepo.deleteByUserId(userId)

    await this.userRepo.delete(userId)
  }
}
