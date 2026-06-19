/**
 * components/ui/MetricCard.jsx
 * 
 * Tarjeta de métrica para el dashboard (estilo contador industrial).
 */

export function MetricCard({ label, value, icon: Icon, acento = 'orange', sub }) {
  const colores = {
    orange: 'var(--orange)',
    green:  'var(--green)',
    red:    'var(--red)',
    amber:  'var(--amber)',
    blue:   'var(--blue)',
  }
  const color = colores[acento] || colores.orange

  return (
    <div style={{
      background: 'var(--bg-card)',
      border: `1px solid var(--border)`,
      borderLeft: `4px solid ${color}`,
      borderRadius: 'var(--radius-md)',
      padding: '1rem 1.2rem',
      display: 'flex',
      alignItems: 'center',
      gap: '1rem',
    }}>
      {Icon && (
        <div style={{
          background: `${color}20`,
          borderRadius: 'var(--radius-sm)',
          padding: '0.5rem',
          display: 'flex',
          alignItems: 'center',
        }}>
          <Icon size={22} color={color} />
        </div>
      )}
      <div>
        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 600 }}>
          {label}
        </div>
        <div style={{ fontSize: '2rem', fontFamily: 'var(--font-display)', fontWeight: 800, color, lineHeight: 1.1, marginTop: '0.15rem' }}>
          {value ?? '—'}
        </div>
        {sub && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>{sub}</div>}
      </div>
    </div>
  )
}
