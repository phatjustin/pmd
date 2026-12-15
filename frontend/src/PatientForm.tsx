import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { z } from 'zod'
import { api, bloodTypes, cache, label, refresh, statuses, useRecord, type Patient } from './api'
import { MedicalList } from './MedicalList'
import { Busy, Fail, Heading } from './shared'

const required = z.string().trim().min(1, 'This field is required.').max(120)
const optional = z
  .string()
  .trim()
  .max(120)
  .transform((s) => s || null)
const day = z.iso
  .date({ error: 'Enter a valid date.' })
  .refine((s) => s <= new Date().toISOString().slice(0, 10), 'Date cannot be in the future.')

function medicalEntries(data: FormData, key: 'conditions' | 'allergies') {
  if (data.has(key + '_none')) return []
  const entries = data.getAll(key + '_saved')
  const draft = data.get(key)
  if (typeof draft === 'string' && draft.trim()) entries.push(draft.trim())
  return entries.length ? entries : null
}

const list = z.array(required).max(50).nullable()
const schema = z
  .object({
    first_name: required,
    last_name: required,
    date_of_birth: day,
    email: optional.refine(
      (s) => !s || /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(s),
      'Enter a valid email address.',
    ),
    phone: optional.refine(
      (s) => !s || (/^\+?[0-9 ().-]+$/.test(s) && /^\d{7,15}$/.test(s.replace(/\D/g, ''))),
      'Enter a phone number with 7 to 15 digits.',
    ),
    address: optional,
    city: optional,
    state: optional,
    zip_code: optional,
    conditions: list,
    allergies: list,
    blood_type: z.union([z.enum(bloodTypes), z.literal('')]).transform((s) => s || null),
    status: z.enum(statuses),
    last_visit: z.union([z.literal(''), day]).transform((s) => s || null),
  })
  .refine((v) => !v.last_visit || v.last_visit >= v.date_of_birth, {
    path: ['last_visit'],
    message: 'Last visit cannot be before birth.',
  })
const names = {
  first_name: 'First name',
  last_name: 'Last name',
  date_of_birth: 'Date of birth',
  email: 'Email',
  phone: 'Phone',
  address: 'Street address',
  city: 'City',
  state: 'State',
  zip_code: 'ZIP code',
  last_visit: 'Last visit',
  status: 'Status',
  blood_type: 'Blood type',
  allergies: 'Allergies',
  conditions: 'Conditions',
}
type Key = keyof typeof names

function Form({ patient }: { patient?: Patient }) {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const navigate = useNavigate()
  const save = useMutation({
    mutationFn: async (payload: z.output<typeof schema>) => {
      const response = patient
        ? await api.put<Patient>('/patients/' + patient.id, payload)
        : await api.post<Patient>('/patients', payload)
      return response.data
    },
    onSuccess: async (p) => {
      cache.setQueryData(['patient', p.id], p)
      refresh(p.id)
      await navigate({ to: '/patients/$id', search: true, params: { id: p.id }, replace: true })
    },
  })
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const result = schema.safeParse({
      ...Object.fromEntries(data),
      conditions: medicalEntries(data, 'conditions'),
      allergies: medicalEntries(data, 'allergies'),
    })
    save.reset()
    if (!result.success) {
      const messages: Record<string, string> = {}
      for (const issue of result.error.issues) messages[String(issue.path[0])] ??= issue.message
      setErrors(messages)
      const first = e.currentTarget.elements.namedItem(Object.keys(messages)[0])
      if (first instanceof HTMLElement) first.focus()
      return
    }
    setErrors({})
    save.mutate(result.data)
  }
  function field(key: Key) {
    if (key === 'allergies' || key === 'conditions') {
      return (
        <MedicalList
          key={key}
          name={key}
          label={names[key]}
          initial={patient?.[key] ?? null}
          error={errors[key]}
        />
      )
    }
    const initial = patient?.[key] ?? (key === 'status' ? 'active' : '')
    const props = {
      name: key,
      id: key,
      defaultValue: initial,
      'aria-invalid': !!errors[key],
      'aria-describedby': errors[key] ? key + '-error' : undefined,
    }
    const required = ['first_name', 'last_name', 'date_of_birth'].includes(key)
    const type = ['date_of_birth', 'last_visit'].includes(key)
      ? 'date'
      : key === 'email'
        ? 'email'
        : key === 'phone'
          ? 'tel'
          : 'text'
    return (
      <div key={key}>
        <label htmlFor={key}>
          {names[key]}
          {required && <span aria-hidden> *</span>}
        </label>
        {key === 'status' || key === 'blood_type' ? (
          <select {...props}>
            {key === 'blood_type' && <option value="">Unknown</option>}
            {(key === 'status' ? statuses : bloodTypes).map((s) => (
              <option value={s} key={s}>
                {label(s)}
              </option>
            ))}
          </select>
        ) : (
          <input {...props} type={type} required={required} maxLength={120} />
        )}
        {errors[key] && (
          <span className="fieldError" id={key + '-error'}>
            {errors[key]}
          </span>
        )}
      </div>
    )
  }
  return (
    <>
      <Heading title={patient ? 'Edit patient' : 'Add patient'} />
      <form onSubmit={submit} className="panel recordForm" noValidate>
        <fieldset disabled={save.isPending}>
          <legend>Personal information</legend>
          <div className="fields">{(Object.keys(names) as Key[]).slice(0, 9).map(field)}</div>
        </fieldset>
        <fieldset disabled={save.isPending}>
          <legend>Medical information</legend>
          <div className="fields">{(Object.keys(names) as Key[]).slice(9).map(field)}</div>
          <p>
            Press Enter or Add after each entry. Saving includes the last entry. Leave blank if
            unknown.
          </p>
        </fieldset>
        {save.error && <Fail error={save.error} />}
        <footer>
          {patient ? (
            <Link className="button" to="/patients/$id" search params={{ id: patient.id }}>
              Cancel
            </Link>
          ) : (
            <Link className="button" to="/patients" search>
              Cancel
            </Link>
          )}
          <button className="primary" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : patient ? 'Save changes' : 'Create patient'}
          </button>
        </footer>
      </form>
    </>
  )
}
function Edit({ id }: { id: string }) {
  const { data, error, refetch } = useRecord(id)
  return error ? (
    <Fail error={error} retry={refetch} />
  ) : data ? (
    <Form patient={data} key={id} />
  ) : (
    <Busy />
  )
}
export default function PatientForm() {
  const { id } = useParams({ strict: false })
  return id ? <Edit id={id} /> : <Form />
}
