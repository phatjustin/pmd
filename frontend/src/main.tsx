import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
  useRouterState,
} from '@tanstack/react-router'
import {
  LayoutDashboard,
  UsersRound,
  BookOpen,
  ArrowUpRight,
  CalendarDays,
  Hospital,
  Plus,
} from 'lucide-react'
import { cache } from './api'
import Dashboard from './Dashboard'
import Patients from './Patients'
import { patientSearch } from './patientSearch'
import Detail from './Detail'
import { Busy } from './shared'
import './style.css'

const LazyForm = lazy(() => import('./PatientForm'))
function PatientForm() {
  return (
    <Suspense fallback={<Busy />}>
      <LazyForm />
    </Suspense>
  )
}

function Layout() {
  const path = useRouterState({ select: (s) => s.location.pathname })
  const current =
    path === '/'
      ? 'Dashboard'
      : path === '/patients'
        ? 'Patients'
        : path === '/patients/new'
          ? 'New patient'
          : path.endsWith('/edit')
            ? 'Edit patient'
            : path.startsWith('/patients/')
              ? 'Patient record'
              : 'Page not found'
  return (
    <div className="shell">
      <aside>
        <Link className="brand" to="/">
          <span className="mark">
            <Plus size={29} strokeWidth={4} />
          </span>
          PMD
        </Link>
        <nav aria-label="Main navigation">
          <small>Workspace</small>
          <Link to="/" activeOptions={{ exact: true }}>
            <LayoutDashboard />
            Dashboard
          </Link>
          <Link to="/patients" search>
            <UsersRound />
            Patients
          </Link>
        </nav>
        <div className="asideFoot">
          <a href="/api/docs" target="_blank" rel="noreferrer">
            <BookOpen />
            API reference
            <ArrowUpRight size={15} />
          </a>
          <div className="clinic">
            <Hospital size={21} />
            <div>
              Westbrook Medical<span>Demo practice</span>
            </div>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header>
          <div className="crumb">
            {path.startsWith('/patients/') ? (
              <Link to="/patients" search>
                Patients
              </Link>
            ) : (
              <span>Workspace</span>
            )}
            <span>/</span>
            <b>{current}</b>
          </div>
          <div className="date">
            <CalendarDays size={16} />
            {new Date().toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </div>
        </header>
        <main>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
function Missing() {
  return (
    <section className="panel empty">
      <h1>404</h1>
      <p>We couldn't find that page.</p>
      <Link className="link" to="/">
        Return to dashboard
      </Link>
    </section>
  )
}
const root = createRootRoute({ component: Layout, notFoundComponent: Missing })
function route<const P extends string>(path: P, component: () => React.JSX.Element) {
  return createRoute({ getParentRoute: () => root, path, component })
}
const router = createRouter({
  routeTree: root.addChildren([
    route('/', Dashboard),
    createRoute({
      getParentRoute: () => root,
      path: '/patients',
      component: Patients,
      validateSearch: patientSearch,
    }),
    route('/patients/new', PatientForm),
    route('/patients/$id', Detail),
    route('/patients/$id/edit', PatientForm),
  ]),
  scrollRestoration: true,
})
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={cache}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
