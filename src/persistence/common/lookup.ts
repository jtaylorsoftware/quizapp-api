import { Document } from 'mongodb'

/**
 * Aggregation stages that look up the documents in collection `from` whose
 * `_id` matches `localField` (one id or an array of them), keep only
 * `projection` of each, and store them as an array in `as`.
 *
 * Uses `$lookup` with both `localField` and a `pipeline`, so it needs
 * MongoDB 5.0 or later.
 */
export function lookupById(
  from: string,
  localField: string,
  as: string,
  projection: Document
): Document[] {
  return [
    {
      $lookup: {
        from,
        localField,
        foreignField: '_id',
        pipeline: [{ $project: projection }],
        as,
      },
    },
  ]
}

/**
 * Aggregation stages that set `as` to the username of the user whose id is in
 * `localField`, or leave it unset if there is no such user.
 */
export function lookupUsername(
  users: string,
  localField: string,
  as: string
): Document[] {
  return [
    ...lookupById(users, localField, as, { _id: 0, username: 1 }),
    { $set: { [as]: { $first: `$${as}.username` } } },
  ]
}

/**
 * Aggregation stages that set `as` to the usernames of the users whose ids are
 * in the array `localField`. Ids with no user are skipped.
 */
export function lookupUsernames(
  users: string,
  localField: string,
  as: string
): Document[] {
  return [
    ...lookupById(users, localField, as, { _id: 0, username: 1 }),
    { $set: { [as]: `$${as}.username` } },
  ]
}
