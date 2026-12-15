import { Link } from '@tanstack/react-router'
import {
  ChevronRight,
  LoaderCircle,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Plus,
  AlertCircle,
  UserRoundSearch,
} from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { type Row, type Status, label, errorText, fullName, formatDate } from './api'

export function AddPatient() {
  return (
    <Link className="button primary" to="/patients/new" search>
      <Plus size={18} />
      Add patient
    </Link>
  )
}
export function Fail({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div role="alert" className="error">
      <AlertCircle size={18} />
      {errorText(error)}
      {retry && (
        <button type="button" className="link" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  )
}
export function Busy() {
  return (
    <div role="status" className="empty">
      <LoaderCircle className="spin" size={22} />
      Loading…
    </div>
  )
}
export function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="heading">
      <h1>{title}</h1>
      {children}
    </div>
  )
}
export function Avatar({ person: p }: { person: Row }) {
  return (
    <span
      aria-hidden
      className={'avatar tone' + ((p.first_name.charCodeAt(0) + p.last_name.charCodeAt(0)) % 5)}
    >
      {p.first_name[0]}
      {p.last_name[0]}
    </span>
  )
}
export function Badge({ status }: { status: Status }) {
  return (
    <span className={'badge ' + status}>
      <i />
      {label(status)}
    </span>
  )
}
export function Confirm({
  title,
  message,
  onConfirm,
  children,
  pending,
}: {
  title: string
  message: string
  onConfirm: () => void
  children: ReactNode
  pending: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button
        disabled={pending}
        type="button"
        aria-label={title}
        className="danger"
        onClick={() => ref.current?.showModal()}
      >
        {children}
      </button>
      <dialog aria-label={title} ref={ref}>
        <h2>{title}?</h2>
        <p>{message}</p>
        <div className="actions">
          <button onClick={() => ref.current?.close()}>Cancel</button>
          <button
            className="remove"
            onClick={() => {
              ref.current?.close()
              onConfirm()
            }}
          >
            Confirm deletion
          </button>
        </div>
      </dialog>
    </>
  )
}
export const columns = {
  last_name: 'Patient',
  age: 'Age',
  last_visit: 'Last visit',
  status: 'Status',
}
export type SortKey = keyof typeof columns
export function PatientTable({
  rows,
  sort,
  order,
  onSort,
}: {
  rows: Row[]
  sort?: SortKey
  order?: string
  onSort?: (k: SortKey) => void
}) {
  if (!rows.length)
    return (
      <div className="empty">
        <UserRoundSearch /> No patients found
      </div>
    )
  return (
    <table>
      <thead>
        <tr>
          {(Object.keys(columns) as SortKey[]).map((k) => {
            const Icon = sort !== k ? ArrowUpDown : order === 'asc' ? ArrowUp : ArrowDown
            return (
              <th
                key={k}
                scope="col"
                aria-sort={sort === k ? (order === 'asc' ? 'ascending' : 'descending') : undefined}
              >
                {onSort ? (
                  <button onClick={() => onSort(k)}>
                    {columns[k]}
                    <Icon size={14} />
                  </button>
                ) : (
                  columns[k]
                )}
              </th>
            )
          })}
          <th aria-label="Open" />
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id}>
            <td>
              <Link className="person" to="/patients/$id" search params={{ id: p.id }}>
                <Avatar person={p} />
                <span>{fullName(p)}</span>
              </Link>
            </td>
            <td data-label="Age">{p.age}</td>
            <td data-label="Last visit">{formatDate(p.last_visit)}</td>
            <td>
              <Badge status={p.status} />
            </td>
            <td>
              <ChevronRight size={17} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
