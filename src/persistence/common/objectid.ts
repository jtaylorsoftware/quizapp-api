import { ObjectId } from 'mongodb'

import { InvalidObjectIdError } from './errors'

export function toObjectId(value: string | ObjectId): ObjectId {
  if (!ObjectId.isValid(value)) {
    throw new InvalidObjectIdError()
  }

  return value instanceof ObjectId ? value : new ObjectId(value)
}

export function toObjectIds(
  values: ReadonlyArray<string | ObjectId>
): ObjectId[] {
  if (values.some((value) => !ObjectId.isValid(value))) {
    throw new InvalidObjectIdError()
  }

  return values.map((value) =>
    value instanceof ObjectId ? value : new ObjectId(value)
  )
}
