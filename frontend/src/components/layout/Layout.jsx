/**
 * components/layout/Layout.jsx
 * 
 * Shell principal: sidebar + área de contenido.
 * 
 * Protege rutas: redirige al login si no hay sesión.
 */

import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { Sidebar } from './Sidebar'
import { Spinner } from '../ui/Badge'
import { Toaster } from 'react-hot-toast'

export function Layout() {
  const { token, cargando } = useAuth()

  if (cargando) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
        <Spinner />
      </div>
    )
  }

  if (!token) return <Navigate to="/login" replace />

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar />
      <main style={{
        flex: 1,
        overflowY: 'auto',
        padding: '1.8rem 2rem',
        background: 'var(--bg-primary)',
      }}>
        <div className="page-enter">
          <Outlet />
        </div>
      </main>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: 'var(--bg-card2)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border)',
            fontFamily: 'var(--font-body)',
            fontSize: '0.9rem',
          },
          success: { iconTheme: { primary: 'var(--green)', secondary: '#000' } },
          error:   { iconTheme: { primary: 'var(--red)',   secondary: '#fff' } },
        }}
      />
    </div>
  )
}

/**
 * Componente guardia para rutas exclusivas de administrador.
 */
export function SoloAdmin({ children }) {
  const { esAdmin } = useAuth()
  if (!esAdmin) return <Navigate to="/dashboard" replace />
  return children
}
