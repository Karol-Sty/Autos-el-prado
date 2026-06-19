/**
 * components/ui/Badge.jsx
 * 
 * Barrel de componentes UI reutilizables del sistema.
 *
 * Exporta: Badge, AlertBox, Spinner, EmptyState, PageHeader, Modal
 */

/**
 * Badge — Etiqueta de estado con variante visual según tipo.
 */
export function Badge({ tipo }) {
  const mapa = {
    'Administrador': 'badge-admin',
    'Empleado':      'badge-emp',
    'Bueno':         'badge-bueno',
    'Regular':       'badge-regular',
    'Dañado':        'badge-danado',
    'Normal':        'badge-normal',
    'Stock bajo':    'badge-bajo',
    'Sin stock':     'badge-sinstock',
    'Pendiente':     'badge-pendiente',
    'Cumplida':      'badge-cumplida',
    'Entrada':       'badge-entrada',
    'Salida':        'badge-salida',
  }
  return <span className={`badge ${mapa[tipo] || 'badge-emp'}`}>{tipo}</span>
}

/**
 * AlertBox — Caja de alerta con variantes: info, success, error, warning.
 */
export function AlertBox({ tipo = 'info', children }) {
  return <div className={`alert alert-${tipo}`}>{children}</div>
}

/**
 * Spinner — Indicador de carga circular.
 */
export function Spinner() {
  return <div className="spinner" />
}

/**
 * EmptyState — Placeholder visual para tablas o listas sin datos.
 */
export function EmptyState({ mensaje = 'No hay datos disponibles.' }) {
  return (
    <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-muted)' }}>
      <div style={{ fontSize: '2rem', marginBottom: '0.5rem', opacity: 0.4 }}>📦</div>
      <div style={{ fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.1em' }}>{mensaje}</div>
    </div>
  )
}

/**
 * PageHeader — Cabecera de página con título, subtítulo y slot para acciones.
 */
export function PageHeader({ titulo, subtitulo, children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
      <div>
        <h1>{titulo}</h1>
        {subtitulo && <p className="page-subtitle">{subtitulo}</p>}
      </div>
      {children && <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>{children}</div>}
    </div>
  )
}

/**
 * Modal — Overlay con tarjeta centrada, cierre por backdrop y botón ×.
 */
export function Modal({ abierto, onCerrar, titulo, children }) {
  if (!abierto) return null
  return (
    <div onClick={onCerrar} style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1000, padding: '1rem',
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        background: 'var(--bg-card)', border: '1px solid var(--border)',
        borderRadius: 'var(--radius-lg)', padding: '1.5rem',
        width: '100%', maxWidth: '560px', maxHeight: '90vh', overflowY: 'auto',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.2rem' }}>
          <div className="card-header" style={{ margin: 0, border: 'none', padding: 0 }}>{titulo}</div>
          <button onClick={onCerrar} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.4rem', lineHeight: 1 }}>×</button>
        </div>
        {children}
      </div>
    </div>
  )
}
