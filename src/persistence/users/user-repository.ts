import { Collection } from 'mongodb'
import User from 'domain/users/user'
import UserModel from './user-model'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import Repository from 'repositories/repository'
import { IUserRepository } from 'domain/users/user-repository'
import UserMapper from './user-mapper'
import { toObjectIds } from 'persistence/common/objectid'

export default class UserRepository
  extends Repository<User, UserModel>
  implements IUserRepository
{
  constructor(collection: Collection<UserModel>) {
    super(collection, new UserMapper())
  }

  async getUsernames(ids: readonly IdType[]): Promise<string[]> {
    const objectIds = toObjectIds(ids)
    return await this.collection
      .find({ _id: { $in: objectIds } })
      .map((user) => user.username)
      .toArray()
  }

  async getUserIds(usernames: string[]): Promise<IdType[]> {
    return await this.collection
      .find({ username: { $in: usernames } })
      .map((user) => user._id.toHexString())
      .toArray()
  }

  async findByEmail(email: string): Promise<Saved<User> | null> {
    const doc = await this.collection.findOne({ email })
    return doc == null ? null : this.mapper.fromEntity(doc)
  }

  async findByUsername(username: string): Promise<Saved<User> | null> {
    const doc = await this.collection.findOne({ username })
    return doc == null ? null : this.mapper.fromEntity(doc)
  }

  async updateEmail(user: IdType, email: string): Promise<void> {
    await this.update(user, { email })
  }

  async updatePassword(user: IdType, password: string): Promise<void> {
    await this.update(user, { password })
  }
}
