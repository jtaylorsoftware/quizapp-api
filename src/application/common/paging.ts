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
