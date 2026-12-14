import { Collection } from 'mongodb'
import User from 'domain/users/user'
import UserModel from './user-model'
import { IdType } from 'domain/common/entity-id'
import Saved from 'domain/common/saved'
import { IUserRepository } from 'domain/users/user-repository'
import UserMapper from './user-mapper'
import { toObjectId, toObjectIds } from 'persistence/common/objectid'

export default class UserRepository implements IUserRepository {
  private readonly mapper = new UserMapper()

  constructor(private readonly collection: Collection<UserModel>) {}

  async insert(data: User): Promise<Saved<User>> {
    const doc = this.mapper.toEntity(data)
    const { insertedId } = await this.collection.insertOne(doc)
    return this.mapper.fromEntity({ ...doc, _id: insertedId })
  }

  async findById(id: IdType): Promise<Saved<User> | null> {
    const doc = await this.collection.findOne({ _id: toObjectId(id) })
    return doc == null ? null : this.mapper.fromEntity(doc)
  }

  async findByIds(ids: readonly IdType[]): Promise<Saved<User>[]> {
    return this.collection
      .find({ _id: { $in: toObjectIds(ids) } })
      .map((doc) => this.mapper.fromEntity(doc))
      .toArray()
  }

  async findByUsernames(usernames: readonly string[]): Promise<Saved<User>[]> {
    return this.collection
      .find({ username: { $in: [...usernames] } })
      .map((doc) => this.mapper.fromEntity(doc))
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
    await this.collection.updateOne(
      { _id: toObjectId(user) },
      { $set: { ...this.mapper.toUpdate({ email }), updatedAt: new Date() } }
    )
  }

  async updatePassword(user: IdType, password: string): Promise<void> {
    await this.collection.updateOne(
      { _id: toObjectId(user) },
      { $set: { ...this.mapper.toUpdate({ password }), updatedAt: new Date() } }
    )
  }

  async delete(id: IdType): Promise<void> {
    await this.collection.deleteOne({ _id: toObjectId(id) })
  }
}
