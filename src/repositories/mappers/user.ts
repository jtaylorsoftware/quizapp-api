import { WithId } from 'mongodb'
import User from 'domain/user'
import Saved from 'domain/saved'
import UserModel from 'models/user'
import IMapper from './mapper'

/**
 * Converts between {@link User} and the {@link UserModel} that stores it.
 */
export default class UserMapper implements IMapper<User, UserModel> {
  fromEntity(doc: WithId<UserModel>): Saved<User> {
    return {
      id: doc._id.toHexString(),
      date: doc.date,
      username: doc.username,
      email: doc.email,
      password: doc.password,
      role: doc.role,
    }
  }

  toEntity(data: User): UserModel {
    return new UserModel(data.username, data.email, data.password, data.role)
  }

  toUpdate(data: Partial<User>): Partial<UserModel> {
    const { id: _ignoredId, date: _ignoredDate, ...rest } = data
    return rest
  }
}
