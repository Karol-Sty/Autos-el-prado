/**
 * components/layout/Sidebar.jsx
 */

import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import {
  LayoutDashboard, Package, ArrowLeftRight, Bell,
  TrendingUp, Users, ShieldCheck, LogOut, Wrench,
  FileDown, UserCircle, Truck, Link,
} from 'lucide-react'

const MENU_TODOS = [
  { to: '/dashboard',   label: 'Dashboard',   Icon: LayoutDashboard },
  { to: '/inventario',  label: 'Inventario',  Icon: Package },
  { to: '/movimientos', label: 'Movimientos', Icon: ArrowLeftRight },
  { to: '/alertas',     label: 'Alertas',     Icon: Bell },
  { to: '/historial',   label: 'Historial',   Icon: FileDown },
  { to: '/perfil',      label: 'Mi Perfil',   Icon: UserCircle },
]

const MENU_ADMIN = [
  { to: '/importar-lote',  label: 'Importar Lote',  Icon: Truck },
  { to: '/compatibilidad', label: 'Compatibilidad', Icon: Link },
  { to: '/prediccion',     label: 'Predicción IA',  Icon: TrendingUp },
  { to: '/usuarios',       label: 'Usuarios',       Icon: Users },
  { to: '/auditoria',      label: 'Auditoría',      Icon: ShieldCheck },
]

export function Sidebar() {
  const { usuario, esAdmin, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  const menu = esAdmin ? [...MENU_TODOS, ...MENU_ADMIN] : MENU_TODOS

  return (
    <aside style={{
      width: '220px',
      minWidth: '220px',
      background: 'var(--bg-sidebar)',
      borderRight: '2px solid var(--orange)',
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      position: 'sticky',
      top: 0,
      overflowY: 'auto',
    }}>
      {/* Logo */}
      <div style={{ padding: '1.4rem 1.2rem 1rem', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Wrench size={22} color="var(--orange)" />
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 800, letterSpacing: '0.08em', color: 'var(--orange)', textTransform: 'uppercase', lineHeight: 1 }}>
              El Prado
            </div>
            <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>
              Inventario
            </div>
          </div>
        </div>
      </div>

      {/* Navegación */}
      <nav style={{ flex: 1, padding: '0.8rem 0' }}>
        {menu.map(({ to, label, Icon }, i) => (
          <div key={to}>
            {/* Separador antes de la sección admin */}
            {esAdmin && i === MENU_TODOS.length && (
              <div style={{
                padding: '0.4rem 1.2rem 0.2rem',
                fontSize: '0.6rem',
                color: 'var(--text-dim)',
                textTransform: 'uppercase',
                letterSpacing: '0.15em',
                marginTop: '0.4rem',
                borderTop: '1px solid var(--border)',
              }}>
                Admin
              </div>
            )}
            <NavLink to={to} style={({ isActive }) => ({
              display: 'flex',
              alignItems: 'center',
              gap: '0.7rem',
              padding: '0.6rem 1.2rem',
              textDecoration: 'none',
              fontFamily: 'var(--font-display)',
              fontSize: '0.9rem',
              fontWeight: 700,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              color: isActive ? 'var(--orange)' : 'var(--text-muted)',
              background: isActive ? 'rgba(249,115,22,0.08)' : 'transparent',
              borderLeft: isActive ? '3px solid var(--orange)' : '3px solid transparent',
              transition: 'all 0.15s ease',
            })}>
              <Icon size={16} />
              {label}
            </NavLink>
          </div>
        ))}
      </nav>

      {/* Usuario y logout */}
      <div style={{ padding: '1rem 1.2rem', borderTop: '1px solid var(--border)' }}>
        <div style={{ marginBottom: '0.6rem' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {usuario?.nombre}
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
            {usuario?.rol}
            {!usuario?.activo && <span style={{ color: 'var(--red)', marginLeft: '0.4rem' }}>(desactivado)</span>}
          </div>
        </div>
        <button onClick={handleLogout} className="btn btn-secondary btn-sm btn-full">
          <LogOut size={13} /> Salir
        </button>
      </div>
    </aside>
  )
}
