import { Collection, Document, Filter, WithId } from 'mongodb'

export const DEFAULT_PAGE_LIMIT = 20
export const MAX_PAGE_LIMIT = 100

/**
 * Options for requesting one page of a list.
 */
export interface PageOptions {
  /** 1-based page number. Defaults to 1. */
  page?: number
  /** Maximum items per page. Defaults to {@link DEFAULT_PAGE_LIMIT}. */
  limit?: number
}

/**
 * One page of a list, along with the information needed to page through the rest.
 */
export interface Page<T> {
  items: T[]
  /** Total number of items across all pages. */
  total: number
  /** 1-based page number of this page. */
  page: number
  /** Maximum items per page used for this request. */
  limit: number
}

/**
 * Fills in defaults and clamps `page` and `limit` to valid ranges.
 */
export function resolvePageOptions(
  opts: PageOptions = {}
): Required<PageOptions> {
  const page = Math.max(1, Math.floor(opts.page ?? 1))
  const limit = Math.min(
    MAX_PAGE_LIMIT,
    Math.max(1, Math.floor(opts.limit ?? DEFAULT_PAGE_LIMIT))
  )
  return { page, limit }
}

/**
 * Finds one page of documents matching `filter`, newest first (by `_id`),
 * along with the total count of matching documents, in a single query.
 */
export async function findPage<T extends Document>(
  collection: Collection<T>,
  filter: Filter<T>,
  opts?: PageOptions
): Promise<Page<WithId<T>>> {
  const { page, limit } = resolvePageOptions(opts)

  const [result] = await collection
    .aggregate<{ items: WithId<T>[]; total: number }>([
      { $match: filter },
      // Sort on a unique field so the order, and therefore page contents, is stable
      { $sort: { _id: -1 } },
      {
        $facet: {
          items: [{ $skip: (page - 1) * limit }, { $limit: limit }],
          total: [{ $count: 'n' }],
        },
      },
      // $count emits nothing when there are no matches, so default to 0
      {
        $project: {
          items: 1,
          total: { $ifNull: [{ $first: '$total.n' }, 0] },
        },
      },
    ])
    .toArray()

  return {
    items: result?.items ?? [],
    total: result?.total ?? 0,
    page,
    limit,
  }
}
