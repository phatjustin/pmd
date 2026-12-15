import { statuses, type Status } from './api'
import { columns, type SortKey } from './shared'

export const pageSizes = [10, 20, 50, 100]
export const initial = {
  search: '',
  status: '' as Status | '',
  sort_by: 'last_name' as SortKey,
  sort_order: 'asc' as 'asc' | 'desc',
  page: 1,
  page_size: 10,
}
export type Filters = typeof initial

export function patientSearch(raw: Record<string, unknown>): Partial<Filters> {
  const result: Partial<Filters> = {}
  if (typeof raw.search === 'string' && raw.search.trim())
    result.search = raw.search.trim().slice(0, 120)
  const status = statuses.find((value) => value === raw.status)
  if (status) result.status = status
  if (
    typeof raw.sort_by === 'string' &&
    Object.hasOwn(columns, raw.sort_by) &&
    raw.sort_by !== initial.sort_by
  )
    result.sort_by = raw.sort_by as SortKey
  if (raw.sort_order === 'desc') result.sort_order = 'desc'
  if (
    typeof raw.page === 'number' &&
    Number.isInteger(raw.page) &&
    raw.page > 1 &&
    raw.page <= 1_000_000
  )
    result.page = raw.page
  if (
    typeof raw.page_size === 'number' &&
    pageSizes.includes(raw.page_size) &&
    raw.page_size !== initial.page_size
  )
    result.page_size = raw.page_size
  return result
}
