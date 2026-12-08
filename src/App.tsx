import { useEffect, useState } from 'react'
import { useApp } from './store'
import AddView from './views/AddView'
import DashView from './views/DashView'
import BalanceView from './views/BalanceView'
import VaultView from './views/VaultView'
import CategoriesView from './views/CategoriesView'
import SettingsView from './views/SettingsView'
import { fmtARS } from './lib/format'
import AuthGate from './components/AuthGate'

type Route = 'add' | 'dash' | 'balance' | 'vault' | 'cats' | 'settings'
const NAV: { id: Route; label: string; ico: string; mobile: boolean }[] = [
  { id: 'add', label: 'Cargar', ico: '➕', mobile: true },
  { id: 'dash', label: 'Gastos', ico: '📊', mobile: true },
  { id: 'balance', label: 'Balance', ico: '⚖️', mobile: true },
  { id: 'vault', label: 'Ahorros', ico: '🔒', mobile: true },
  { id: 'cats', label: 'Categorías', ico: '🏷️', mobile: false },
  { id: 'settings', label: 'Ajustes', ico: '⚙️', mobile: true },
]

const isDesktop = () => window.matchMedia('(min-width: 900px)').matches

export default function App() {
  const { state, sync } = useApp()
  // celu: abre en "Cargar" · compu: abre en el análisis
  const [route, setRoute] = useState<Route>(() => (isDesktop() ? 'dash' : 'add'))
  useEffect(() => { window.scrollTo(0, 0) }, [route])

  const gated = sync.recovering || sync.status === 'loading' || ((sync.status === 'signedout' || sync.status === 'nohousehold') && !sync.skipped)
  if (gated) return <AuthGate />

  const view = {
    add: <AddView />,
    dash: <DashView />,
    balance: <BalanceView />,
    vault: <VaultView />,
    cats: <CategoriesView />,
    settings: <SettingsView goCats={() => setRoute('cats')} />,
  }[route]

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="logo">$</span> Nuestros Gastos</div>
        {NAV.map((n) => (
          <button key={n.id} className={'nav' + (route === n.id ? ' on' : '')} onClick={() => setRoute(n.id)} aria-current={route === n.id}>
            <span aria-hidden>{n.ico}</span> {n.label}
          </button>
        ))}
        <div className="grow" />
        <div className="card small" style={{ boxShadow: 'none' }}>
          <div className="muted">Dólar blue</div>
          <b className="num">{fmtARS(state.rate.value)}</b>
          <div className="muted" style={{ fontSize: '.72rem' }}>{rateNote(state.rate)}</div>
        </div>
      </aside>
      <main className="main">{view}</main>
      <nav className="tabbar" aria-label="Principal">
        {NAV.filter((n) => n.mobile).map((n) => (
          <button key={n.id} className={route === n.id ? 'on' : ''} onClick={() => setRoute(n.id)} aria-current={route === n.id}>
            <span className="ico" aria-hidden>{n.ico}</span>{n.label}
          </button>
        ))}
      </nav>
    </div>
  )
}

export function rateNote(r: { updatedAt: number; source: string }) {
  if (r.source === 'default') return 'valor de ejemplo · sin actualizar'
  const mins = Math.round((Date.now() - r.updatedAt) / 60000)
  const ago = mins < 1 ? 'recién' : mins < 60 ? `hace ${mins} min` : mins < 1440 ? `hace ${Math.round(mins / 60)} h` : `hace ${Math.round(mins / 1440)} d`
  return `${r.source === 'manual' ? 'manual' : 'online'} · ${ago}`
}
