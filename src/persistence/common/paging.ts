import { Collection, Document, Filter, WithId } from 'mongodb'
import {
  Page,
  PageOptions,
  resolvePageOptions,
} from 'application/common/paging'

/**
 * Finds one page of documents matching `filter`, newest first (by `_id`),
 * along with the total count of matching documents, in a single query.
 *
 * @param itemStages aggregation stages to run on the page's documents only,
 * such as `$lookup`s, after they are picked. `TItem` is what they produce.
 */
export async function findPage<T extends Document, TItem = WithId<T>>(
  collection: Collection<T>,
  filter: Filter<T>,
  opts?: PageOptions,
  itemStages: Document[] = []
): Promise<Page<TItem>> {
  const { page, limit } = resolvePageOptions(opts)

  const [result] = await collection
    .aggregate<{ items: TItem[]; total: number }>([
      { $match: filter },
      // Sort on a unique field so the order, and therefore page contents, is stable
      { $sort: { _id: -1 } },
      {
        $facet: {
          items: [
            { $skip: (page - 1) * limit },
            { $limit: limit },
            ...itemStages,
          ],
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
