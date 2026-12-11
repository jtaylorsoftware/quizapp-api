import { ObjectId } from 'mongodb'

import { InvalidIdError } from 'domain/common/errors'

export function toObjectId(value: string | ObjectId): ObjectId {
  if (!ObjectId.isValid(value)) {
    throw new InvalidIdError()
  }

  return value instanceof ObjectId ? value : new ObjectId(value)
}

export function toObjectIds(
  values: ReadonlyArray<string | ObjectId>
): ObjectId[] {
  if (values.some((value) => !ObjectId.isValid(value))) {
    throw new InvalidIdError()
  }

  return values.map((value) =>
    value instanceof ObjectId ? value : new ObjectId(value)
  )
}
