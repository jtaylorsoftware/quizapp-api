import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { IUserRepository } from 'domain/users/user-repository'
import { RegisterUserRequest } from 'application/users/dto/user'
import {
  AuthUserNotFoundError,
  ConflictError,
  IncorrectPasswordError,
  InvalidCredentialsError,
  NotFoundError,
  ValidationError,
} from 'application/common/errors'
import { IQuizRepository } from 'domain/quizzes/quiz-repository'
import { IResultRepository } from 'domain/results/result-repository'
import { Payload } from 'application/common/auth'

/**
 * Provides user and user auth logic, including managing a user's created
 * quizzes and their quiz results (primarily cleaning up references when
 * the user is deleted).
 */
export default class UserService {
  constructor(
    private userRepo: IUserRepository,
    private quizRepo: IQuizRepository,
    private resultRepo: IResultRepository
  ) {}

  /**
   * Authorizes a user, ensuring they exist and present valid credentials.
   *
   * @returns A JWT with the user's id, username and role as its payload.
   * @throws InvalidCredentialsError If no user has the username or the password is wrong.
   */
  async authorizeUser(username: string, password: string): Promise<string> {
    // try to find a user with a matching username
    const user = await this.userRepo.findByUsername(username)
    if (!user) {
      throw new InvalidCredentialsError('username')
    }

    // check if the password matches the user's password
    const isMatch = await bcrypt.compare(password, user.password)
    if (!isMatch) {
      throw new InvalidCredentialsError('password')
    }

    // The JWT will contain the user's id, username, and role.
    const payload: Payload = {
      id: user.id,
      name: user.username,
      role: user.role,
    }

    // use jwt to sign the payload with the secret, expiring in 24 hours
    return jwt.sign(payload, process.env.JWT_SECRET as string, {
      expiresIn: '24h',
    })
  }

  /**
   * Checks that `password` is the user's current password, before a change to their
   * account.
   *
   * @throws AuthUserNotFoundError If the user no longer exists.
   * @throws IncorrectPasswordError If the password is wrong.
   */
  async assertPassword(userId: string, password: string): Promise<void> {
    const user = await this.userRepo.findById(userId)
    if (user == null) {
      throw new AuthUserNotFoundError('User could not be found')
    }
    if (!(await bcrypt.compare(password, user.password))) {
      throw new IncorrectPasswordError()
    }
  }

  /**
   * Updates the user's email.
   *
   * @throws ConflictError If another user already has the email.
   */
  async changeUserEmail(userId: string, email: string): Promise<void> {
    const existingUser = await this.userRepo.findByEmail(email)
    if (existingUser) {
      throw new ConflictError([
        {
          field: 'email',
          message: 'Email is already in use.',
          value: email,
        },
      ])
    }
    await this.userRepo.updateEmail(userId, email)
  }

  /**
   * Updates the user's password.
   */
  async changeUserPassword(userId: string, password: string): Promise<void> {
    const salt = await bcrypt.genSalt(10)
    const encryptedPass = await bcrypt.hash(password, salt)
    await this.userRepo.updatePassword(userId, encryptedPass)
  }

  /**
   * Registers a new user.
   *
   * @returns A JWT with the new user's id, username and role as its payload.
   * @throws ConflictError If the email or username is already in use, with an error for each.
   */
  async registerUser({
    email,
    username,
    password,
    role,
  }: RegisterUserRequest): Promise<string> {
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

    if (errors.length !== 0) {
      throw new ConflictError(errors)
    }

    const salt = await bcrypt.genSalt(10)
    const hashedPassword = await bcrypt.hash(password, salt)

    const user = await this.userRepo.insert({
      username,
      email,
      password: hashedPassword,
      role,
    })

    // Present the user with a JWT containing their id, username, and role.
    const payload: Payload = {
      id: user.id,
      name: username,
      role,
    }

    return jwt.sign(payload, process.env.JWT_SECRET as string, {
      expiresIn: '24h',
    })
  }

  /**
   * Deletes the user and cleans up any data they have ever created, including their
   * quizzes and the results for those quizzes.
   *
   * @throws NotFoundError if the user doesn't exist (probably because of duplicate
   * calls to delete in a short timespan).
   */
  async deleteUser(userId: string): Promise<void> {
    const user = await this.userRepo.findById(userId)
    if (user == null) {
      throw new NotFoundError('User could not be found')
    }

    // Clean up user's results
    await this.resultRepo.deleteByUserId(userId)

    // Clean up user's quizzes completely including results to those quizzes
    // so clients won't find incomplete data
    const userQuizzes = await this.quizRepo.findByUserId(userId)
    await this.resultRepo.deleteIfQuizIdIn(userQuizzes.map((quiz) => quiz.id))
    await this.quizRepo.deleteByUserId(userId)

    await this.userRepo.delete(userId)
  }
}
