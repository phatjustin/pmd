import axios from 'axios'
import { QueryClient, useQuery } from '@tanstack/react-query'

export const statuses = ['active', 'pending', 'inactive'] as const
export type Status = (typeof statuses)[number]
export const bloodTypes = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const
export interface Row {
  id: string
  first_name: string
  last_name: string
  date_of_birth: string
  age: number
  status: Status
  last_visit: string | null
}
export interface Patient extends Row {
  email: string | null
  phone: string | null
  address: string | null
  city: string | null
  state: string | null
  zip_code: string | null
  blood_type: (typeof bloodTypes)[number] | null
  allergies: string[] | null
  conditions: string[] | null
}
export interface Page {
  items: Row[]
  total: number
  total_pages: number
  page: number
  page_size: number
}
export interface Note {
  id: string
  content: string
  timestamp: string
}
export interface Metrics {
  counts: Record<Status, number>
  notes: number
  visits: number[]
  start: string
  recent: Row[]
}
export const api = axios.create({ baseURL: '/api', timeout: 12000 })
export const cache = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30000,
      retry: (count, error) => count < 1 && axios.isAxiosError(error) && !error.response,
    },
  },
})
export function useRecord(id: string) {
  return useQuery({
    queryKey: ['patient', id],
    queryFn: async ({ signal }) => (await api.get<Patient>('/patients/' + id, { signal })).data,
  })
}
export function refresh(id?: string) {
  for (const key of [['dashboard'], ['patients'], ...(id ? [['patient', id]] : [])]) {
    void cache.invalidateQueries({ queryKey: key })
  }
}
export function errorText(error: unknown) {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) return detail.map((d) => d.msg).join('. ')
    if (!error.response) return 'Cannot reach the API. Check your connection and try again.'
  }
  return 'Something went wrong. Please try again.'
}
export function formatDate(date?: string | null) {
  return date
    ? new Date(date + 'T00:00:00').toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'No visits'
}
export function fullName(p: Row) {
  return p.first_name + ' ' + p.last_name
}
export function label(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}
