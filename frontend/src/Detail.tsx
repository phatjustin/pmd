import { useState, type FormEvent } from 'react'
import { Link, useBlocker, useNavigate, useParams } from '@tanstack/react-router'
import { useQuery, useMutation } from '@tanstack/react-query'
import { ArrowLeft, Pencil, Trash2, Plus } from 'lucide-react'
import {
  api,
  refresh,
  cache,
  useRecord,
  fullName,
  formatDate,
  type Patient,
  type Note,
} from './api'
import { Avatar, Badge, Busy, Fail, Confirm } from './shared'

function localNow() {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

type Draft = { text: string; time: string }

function Notes({
  id,
  draft,
  onChange,
  active,
}: {
  id: string
  draft: Draft
  active: boolean
  onChange: (draft: Draft) => void
}) {
  const url = '/patients/' + id + '/notes'
  const { time, text } = draft
  const { data, error, refetch } = useQuery({
    queryKey: ['patient', id, 'notes'],
    enabled: active,
    queryFn: async ({ signal }) => (await api.get<Note[]>(url, { signal })).data,
  })
  const add = useMutation({
    mutationFn: () =>
      api.post(url, { timestamp: new Date(time).toISOString(), content: text.trim() }),
    onSuccess: () => {
      onChange({ text: '', time: localNow() })
      refresh(id)
    },
  })
  const remove = useMutation({
    mutationFn: (note: string) => api.delete(url + '/' + note),
    onSuccess: () => refresh(id),
  })
  function submit(e: FormEvent) {
    e.preventDefault()
    if (text.trim() && time) add.mutate()
  }
  return (
    <div className="padded" hidden={!active}>
      <form onSubmit={submit} className="noteform">
        <label>
          New note
          <textarea
            rows={4}
            required
            maxLength={5000}
            placeholder="Enter a clinical note"
            value={text}
            disabled={add.isPending}
            onChange={(e) => onChange({ time, text: e.target.value })}
          />
        </label>
        <div className="actions">
          <label>
            Local date and time
            <input
              type="datetime-local"
              required
              value={time}
              disabled={add.isPending}
              onChange={(e) => onChange({ text, time: e.target.value })}
            />
          </label>
          <button className="primary" disabled={!text.trim() || add.isPending}>
            <Plus size={17} />
            Add note
          </button>
        </div>
        {add.error && <Fail error={add.error} />}
      </form>
      {remove.error && <Fail error={remove.error} />}
      {error ? (
        <Fail error={error} retry={refetch} />
      ) : !data ? (
        <Busy />
      ) : !data.length ? (
        <p>No clinical notes yet.</p>
      ) : (
        data.map((n) => (
          <article key={n.id}>
            <div className="actions">
              <time dateTime={n.timestamp}>{new Date(n.timestamp).toLocaleString()}</time>
              <Confirm
                title="Delete note"
                message="This note will also be removed from the patient summary."
                pending={remove.isPending}
                onConfirm={() => remove.mutate(n.id)}
              >
                <Trash2 size={16} />
              </Confirm>
            </div>
            <p>{n.content}</p>
          </article>
        ))
      )}
    </div>
  )
}
function Summary({ id }: { id: string }) {
  const { data, error, refetch } = useQuery({
    queryKey: ['patient', id, 'summary'],
    queryFn: async ({ signal }) =>
      (await api.get<{ summary: string }>('/patients/' + id + '/summary', { signal })).data,
  })
  return error ? (
    <Fail error={error} retry={refetch} />
  ) : !data ? (
    <Busy />
  ) : (
    <div className="padded">
      <h2>Patient summary</h2>
      <p className="narrative">{data.summary}</p>
    </div>
  )
}
function infoList(list: string[] | null) {
  return list === null ? 'Not recorded' : list.join(' • ') || 'None reported'
}
function Overview({ p }: { p: Patient }) {
  const fields = {
    'Date of birth': formatDate(p.date_of_birth),
    'Last visit': formatDate(p.last_visit),
    'Blood type': p.blood_type,
    Phone: p.phone,
    Email: p.email,
    Address: [p.address, p.city, p.state, p.zip_code].filter(Boolean).join(', '),
    Conditions: infoList(p.conditions),
    Allergies: infoList(p.allergies),
  }
  return (
    <dl className="padded fields">
      {Object.entries(fields).map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value || 'Not recorded'}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function Detail() {
  const { id } = useParams({ from: '/patients/$id' })
  return <PatientDetail key={id} id={id} />
}

function PatientDetail({ id }: { id: string }) {
  const navigate = useNavigate()
  const [draft, setDraft] = useState<Draft | null>(null)
  const dirty = !!draft?.text.trim()
  useBlocker({
    disabled: !dirty,
    enableBeforeUnload: dirty,
    shouldBlockFn: ({ current, next }) =>
      current.pathname !== next.pathname && !window.confirm('Discard this unsaved clinical note?'),
  })
  const [tab, select] = useState('Overview')
  const { data: p, error, refetch } = useRecord(id)
  const remove = useMutation({
    mutationFn: () => api.delete('/patients/' + id),
    onSuccess: async () => {
      await navigate({ to: '/patients', search: true, replace: true, ignoreBlocker: true })
      cache.removeQueries({ queryKey: ['patient', id] })
      refresh()
    },
  })
  return (
    <>
      <Link className="link back" to="/patients" search>
        <ArrowLeft size={16} />
        Patients
      </Link>
      {error ? (
        <Fail error={error} retry={refetch} />
      ) : !p ? (
        <Busy />
      ) : (
        <>
          <div className="heading profile">
            <Avatar person={p} />
            <div>
              <h1>{fullName(p)}</h1>
              <div className="sub">
                {p.age} years old <Badge status={p.status} />
              </div>
            </div>
            <div className="actions">
              <Link className="button" to="/patients/$id/edit" search params={{ id }}>
                <Pencil size={16} />
                Edit patient
              </Link>
              <Confirm
                title="Delete patient"
                message={
                  'Permanently delete ' +
                  fullName(p) +
                  ' and all their notes?' +
                  (dirty ? ' Your unsaved note will also be discarded.' : '')
                }
                pending={remove.isPending}
                onConfirm={() => remove.mutate()}
              >
                <Trash2 size={16} />
                Delete
              </Confirm>
            </div>
          </div>
          {remove.error && <Fail error={remove.error} />}
          <section className="panel">
            <div className="tabs">
              {['Overview', 'Clinical notes', 'Summary'].map((t) => (
                <button
                  key={t}
                  aria-pressed={t === tab}
                  onClick={() => {
                    if (t === 'Clinical notes' && !draft) setDraft({ time: localNow(), text: '' })
                    select(t)
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            {tab === 'Overview' && <Overview p={p} />}
            {draft && (
              <Notes id={id} draft={draft} onChange={setDraft} active={tab === 'Clinical notes'} />
            )}
            {tab === 'Summary' && <Summary id={id} />}
          </section>
        </>
      )}
    </>
  )
}
