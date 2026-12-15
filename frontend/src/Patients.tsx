import { useEffect, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { Search, ChevronLeft, ChevronRight } from 'lucide-react'
import { api, type Page, label, statuses } from './api'
import { Heading, AddPatient, Busy, Fail, PatientTable, columns, type SortKey } from './shared'
import { initial, pageSizes, patientSearch, type Filters } from './patientSearch'

export default function Patients() {
  const navigate = useNavigate({ from: '/patients' })
  const filters = { ...initial, ...useSearch({ from: '/patients' }) }
  const { search, page, page_size, status, sort_by, sort_order } = filters
  const [input, setInput] = useState(search)

  function updateFilters(next: Filters) {
    void navigate({ search: patientSearch(next), resetScroll: false })
  }

  useEffect(() => setInput(search), [search])
  useEffect(() => {
    if (input.trim() === search) return
    const timer = setTimeout(() => {
      void navigate({
        search: (prev) => patientSearch({ ...prev, search: input, page: 1 }),
        replace: true,
        resetScroll: false,
      })
    }, 300)
    return () => clearTimeout(timer)
  }, [input, search, navigate])

  const { data, error, refetch, isFetching, isPlaceholderData } = useQuery({
    queryKey: ['patients', filters],
    queryFn: async ({ signal }) =>
      (
        await api.get<Page>('/patients', {
          params: { ...filters, status: status || undefined },
          signal,
        })
      ).data,
    placeholderData: keepPreviousData,
  })
  const lastPage = Math.max(1, data?.total_pages ?? page)
  useEffect(() => {
    if (!isPlaceholderData && page > lastPage) {
      void navigate({ search: (prev) => patientSearch({ ...prev, page: lastPage }), replace: true })
    }
  }, [page, lastPage, isPlaceholderData, navigate])

  function sort(k: SortKey) {
    updateFilters({
      ...filters,
      sort_by: k,
      sort_order: k === sort_by && sort_order === 'asc' ? 'desc' : 'asc',
      page: 1,
    })
  }
  return (
    <>
      <Heading title="Patients">
        <AddPatient />
      </Heading>
      <section className="panel">
        <div className="filters">
          <div className="search">
            <Search size={18} />
            <input
              type="search"
              aria-label="Search patients"
              placeholder="Search by name"
              maxLength={120}
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
          </div>
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) =>
              updateFilters({ ...filters, status: e.target.value as Filters['status'], page: 1 })
            }
          >
            <option value="">All statuses</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </select>
          <select
            className="mobileSort"
            aria-label="Sort patients"
            value={sort_by + ':' + sort_order}
            onChange={(e) => {
              const [column, direction] = e.target.value.split(':')
              updateFilters({
                ...filters,
                page: 1,
                sort_by: column as SortKey,
                sort_order: direction === 'desc' ? 'desc' : 'asc',
              })
            }}
          >
            {Object.entries(columns).flatMap(([key, name]) =>
              ['asc', 'desc'].map((o) => (
                <option value={key + ':' + o} key={key + o}>
                  {name} {o === 'asc' ? '↑' : '↓'}
                </option>
              )),
            )}
          </select>
          {(input || status) && (
            <button
              className="link"
              onClick={() => {
                setInput('')
                updateFilters(initial)
              }}
            >
              Clear
            </button>
          )}
        </div>
        {error ? (
          <Fail error={error} retry={refetch} />
        ) : !data ? (
          <Busy />
        ) : (
          <>
            <div aria-busy={isFetching} className={isPlaceholderData ? 'updating' : ''}>
              <PatientTable rows={data.items} sort={sort_by} order={sort_order} onSort={sort} />
            </div>
            <footer>
              <span aria-live="polite">
                {data.total ? (data.page - 1) * data.page_size + 1 : 0}–
                {Math.min(data.page * data.page_size, data.total)} of {data.total}{' '}
                {data.total === 1 ? 'patient' : 'patients'}
              </span>
              <select
                className="compact"
                aria-label="Patients per page"
                value={page_size}
                onChange={(e) => updateFilters({ ...filters, page: 1, page_size: +e.target.value })}
              >
                {pageSizes.map((n) => (
                  <option key={n} value={n}>
                    {n} per page
                  </option>
                ))}
              </select>
              <button
                aria-label="Previous page"
                disabled={page <= 1 || isFetching}
                onClick={() => updateFilters({ ...filters, page: page - 1 })}
              >
                <ChevronLeft size={17} />
              </button>
              <button
                aria-label="Next page"
                disabled={page >= data.total_pages || isFetching}
                onClick={() => updateFilters({ ...filters, page: page + 1 })}
              >
                <ChevronRight size={17} />
              </button>
            </footer>
          </>
        )}
      </section>
    </>
  )
}
