import { useState, type ReactNode } from 'react'
import { useApp } from '../store'

export default function AuthGate() {
  const { sync } = useApp()
  if (sync.recovering) return <Shell><NewPassword /></Shell>
  if (sync.status === 'loading') return <div className="lock" style={{ paddingTop: '30vh' }}><div className="big">💸</div><p className="muted">Cargando…</p></div>
  return (
    <Shell>
      {sync.status === 'signedout' ? <Credentials /> : <Household />}
      <button className="btn ghost block" onClick={sync.skip}>Usar solo en este dispositivo, sin cuenta</button>
    </Shell>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div style={{ minHeight: '100%', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div style={{ width: '100%', maxWidth: 420 }} className="stack">
        <div className="lock" style={{ padding: '8px 0' }}><div className="big">💸</div><h1>Nuestros Gastos</h1><p className="muted" style={{ margin: '6px 0 0' }}>Gastos, ahorro e inversiones en pareja.</p></div>
        {children}
      </div>
    </div>
  )
}

function NewPassword() {
  const { sync } = useApp()
  const [a, setA] = useState(''); const [show, setShow] = useState(false)
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); void sync.setNewPassword(a) }}>
      <h2>Elegí una contraseña nueva</h2>
      <label className="field"><span>Contraseña nueva (mínimo 6)</span>
        <div className="row"><input className="input" type={show ? 'text' : 'password'} autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus minLength={6} required value={a} onChange={(e) => setA(e.target.value)} />
          <button type="button" className="btn sm" onClick={() => setShow(!show)}>{show ? 'Ocultar' : 'Mostrar'}</button></div></label>
      {sync.error && <div className="small bad" role="alert">{sync.error}</div>}
      <button className="btn primary" disabled={sync.busy || a.length < 6}>{sync.busy ? 'Guardando…' : 'Guardar y entrar'}</button>
    </form>
  )
}

function Credentials() {
  const { sync } = useApp()
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('')
  const [show, setShow] = useState(false)
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); void (mode === 'in' ? sync.signIn(email, pw) : sync.signUp(email, pw)) }}>
      <div className="seg" role="tablist" style={{ alignSelf: 'center' }}>
        <button type="button" role="tab" aria-selected={mode === 'in'} className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}>Ingresar</button>
        <button type="button" role="tab" aria-selected={mode === 'up'} className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>Crear cuenta</button>
      </div>
      <label className="field"><span>Email</span><input className="input" type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="field"><span>Contraseña</span>
        <div className="row"><input className="input" type={show ? 'text' : 'password'} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} />
          <button type="button" className="btn sm" onClick={() => setShow(!show)} aria-pressed={show}>{show ? 'Ocultar' : 'Mostrar'}</button></div></label>
      {sync.error && <div className="small bad" role="alert">{sync.error}</div>}
      {sync.notice && <div className="small good" role="status">{sync.notice}</div>}
      <button className="btn primary" disabled={sync.busy}>{sync.busy ? 'Un momento…' : mode === 'in' ? 'Ingresar' : 'Crear cuenta'}</button>
      {mode === 'in' && <button type="button" className="btn ghost sm" disabled={sync.busy || !email.includes('@')} onClick={() => void sync.sendReset(email)}>Olvidé mi contraseña (escribí tu email arriba)</button>}
      <div className="small muted">Esta contraseña es la de la cuenta. La clave de los ahorros es otra, y se crea después.</div>
    </form>
  )
}

function Household() {
  const { sync } = useApp()
  const [code, setCode] = useState('')
  return (
    <div className="card stack">
      <h2>Armá su hogar</h2>
      <p className="muted small" style={{ margin: 0 }}>Hola {sync.email}. Uno de los dos crea el hogar, y el otro se une con un código.</p>
      <button className="btn primary" disabled={sync.busy} onClick={() => void sync.createHousehold()}>Crear el hogar (soy el primero)</button>
      <div className="small muted" style={{ textAlign: 'center' }}>— o —</div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); void sync.joinHousehold(code) }}>
        <input className="input" placeholder="Código de invitación" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="none" autoComplete="off" />
        <button className="btn" disabled={sync.busy || !code.trim()}>Unirme</button>
      </form>
      {sync.error && <div className="small bad" role="alert">{sync.error}</div>}
      <button className="btn ghost sm" onClick={() => void sync.signOut()}>Cerrar sesión</button>
    </div>
  )
}
