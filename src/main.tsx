import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AppProvider } from './store'
import App from './App'
import './styles.css'
import { registerSW } from 'virtual:pwa-register'

// Actualización automática: al volver a la app (o cada 30 min) busca una versión nueva.
// Si la hay, se descarga y la app se recarga sola con ella.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return
    const check = () => { if (navigator.onLine) void reg.update().catch(() => {}) }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check() })
    window.addEventListener('online', check)
    setInterval(check, 30 * 60_000)
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <App />
    </AppProvider>
  </StrictMode>,
)
