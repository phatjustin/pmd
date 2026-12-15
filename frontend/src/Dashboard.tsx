import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  useFloating,
  autoUpdate,
  shift,
  flip,
  offset,
  useInteractions,
  useFocus,
  useHover,
  useRole,
  FloatingPortal,
} from '@floating-ui/react'
import { UsersRound, UserRoundCheck, CalendarCheck2, NotebookText, ArrowRight } from 'lucide-react'
import { api, type Metrics, statuses, label } from './api'
import { AddPatient, Busy, Fail, Heading, PatientTable } from './shared'

function Bar({ height, description }: { height: number; description: string }) {
  const [open, setOpen] = useState(false)
  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip(), shift()],
  })
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useHover(context),
    useFocus(context),
    useRole(context, { role: 'tooltip' }),
  ])
  return (
    <>
      <span
        tabIndex={0}
        aria-label={description}
        ref={refs.setReference}
        {...getReferenceProps()}
        className="bar"
        style={{ height: height + '%' }}
      />
      {open && (
        <FloatingPortal>
          <span
            className="tooltip"
            ref={refs.setFloating}
            style={floatingStyles}
            {...getFloatingProps()}
          >
            {description}
          </span>
        </FloatingPortal>
      )}
    </>
  )
}
function Visits({ data, change }: { data: Metrics; change: (days: number) => void }) {
  const values = data.visits
  const step = Math.max(1, Math.ceil(Math.max(...values) / 4))
  return (
    <section className="panel visits">
      <div className="panelTitle">
        <h2>Patients by last visit</h2>
        <select
          className="compact"
          aria-label="Visit period"
          value={values.length}
          onChange={(e) => change(+e.target.value)}
        >
          {[7, 14, 30].map((n) => (
            <option key={n} value={n}>
              Last {n} days
            </option>
          ))}
        </select>
      </div>
      <div className="chart">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="gridline" style={{ bottom: i * 25 + '%' }}>
            <span>{step * i}</span>
          </div>
        ))}
        {values.map((v, i) => {
          const day = new Date(data.start + 'T00:00:00')
          day.setDate(day.getDate() + i)
          const date = day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
          return (
            <div key={i} className="col">
              <Bar
                height={(100 * v) / (step * 4)}
                description={date + ' · ' + v + (v === 1 ? ' patient' : ' patients')}
              />
              {i % Math.ceil(values.length / 7) === 0 && (
                <span
                  className={
                    i % (Math.ceil(values.length / 7) * 2) === 0 ? 'tick' : 'tick secondary'
                  }
                >
                  {date}
                </span>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
export default function Dashboard() {
  const [days, setDays] = useState(14)
  const { data, error, refetch } = useQuery({
    queryKey: ['dashboard', days],
    queryFn: async ({ signal }) =>
      (await api.get<Metrics>('/dashboard', { params: { days }, signal })).data,
    placeholderData: (prev) => prev,
  })
  if (error) return <Fail error={error} retry={refetch} />
  if (!data) return <Busy />
  const total = Object.values(data.counts).reduce((a, b) => a + b, 0)
  const active = (360 * data.counts.active) / (total || 1)
  const pending = active + (360 * data.counts.pending) / (total || 1)
  const cards = [
    { title: 'Total patients', number: total, icon: UsersRound },
    { title: 'Active patients', number: data.counts.active, icon: UserRoundCheck },
    {
      title: 'Seen in last ' + data.visits.length + ' days',
      number: data.visits.reduce((a, b) => a + b, 0),
      icon: CalendarCheck2,
    },
    { title: 'Clinical notes', number: data.notes, icon: NotebookText },
  ]
  return (
    <>
      <Heading title="Dashboard">
        <AddPatient />
      </Heading>
      <div className="metrics">
        {cards.map(({ title, number, icon: Icon }, i) => (
          <section key={title} className="panel metric">
            <div className={'tile tone' + i}>
              <Icon size={22} />
            </div>
            <div>
              <span>{title}</span>
              <strong>{number.toLocaleString()}</strong>
            </div>
          </section>
        ))}
      </div>
      <div className="charts">
        <Visits data={data} change={setDays} />
        <section className="panel">
          <div className="panelTitle">
            <h2>Patient status</h2>
          </div>
          <div className="breakdown">
            <div
              className="ring"
              aria-hidden
              style={{
                background: total
                  ? 'conic-gradient(var(--chart-active) ' +
                    active +
                    'deg, var(--chart-pending) 0 ' +
                    pending +
                    'deg, var(--chart-inactive) 0)'
                  : 'var(--chart-inactive)',
              }}
            >
              <div>
                <strong>{total}</strong>
                <span>Patients</span>
              </div>
            </div>
            <div className="legend">
              {statuses.map((s) => (
                <div key={s} className={s}>
                  <i />
                  {label(s)}
                  <b>{data.counts[s]}</b>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
      <section className="panel">
        <div className="panelTitle">
          <h2>Recent patients</h2>
          <Link to="/patients" className="link">
            View all
            <ArrowRight size={16} />
          </Link>
        </div>
        <PatientTable rows={data.recent} />
      </section>
    </>
  )
}
