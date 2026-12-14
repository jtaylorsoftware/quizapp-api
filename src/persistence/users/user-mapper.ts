import { WithId } from 'mongodb'
import User from 'domain/users/user'
import Saved from 'domain/common/saved'
import UserModel from './user-model'
import IMapper from 'persistence/common/mapper'

/**
 * Converts between {@link User} and the {@link UserModel} that stores it.
 */
export default class UserMapper implements IMapper<User, UserModel> {
  fromEntity(doc: WithId<UserModel>): Saved<User> {
    return {
      id: doc._id.toHexString(),
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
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
    const {
      id: _ignoredId,
      createdAt: _ignoredCreatedAt,
      updatedAt: _ignoredUpdatedAt,
      ...rest
    } = data
    return rest
  }
}
