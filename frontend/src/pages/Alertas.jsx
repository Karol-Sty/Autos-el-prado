/**
 * pages/Alertas.jsx
 *
 * Gestión de alertas de stock crítico.
 */

import { useEffect, useState } from 'react'
import { alertasApi, usuariosApi } from '../api/client'
import { Badge } from '../components/ui/Badge'
import { Spinner, EmptyState, PageHeader, AlertBox } from '../components/ui/Badge'
import { MetricCard } from '../components/ui/MetricCard'
import { Bell, CheckCircle2, RefreshCw, Copy, PhoneCall } from 'lucide-react'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import { useAuth } from '../context/AuthContext'

export default function Alertas() {
  const { esAdmin } = useAuth()
  const [alertas,   setAlertas]   = useState([])
  const [admins,    setAdmins]    = useState([])
  const [cargando,  setCargando]  = useState(true)
  const [marcando,  setMarcando]  = useState(null)

  const cargar = () => {
    setCargando(true)
    alertasApi.listar()
      .then(r => setAlertas(r.data))
      .finally(() => setCargando(false))
  }

  useEffect(() => {
    cargar()
    // Cargar lista de admins solo para empleados (para mostrar a quién contactar)
    if (!esAdmin) {
      usuariosApi.listar()
        .then(r => setAdmins((r.data ?? []).filter(u => u.rol === 'Administrador' && u.activo)))
        .catch(() => {})
    }
  }, [])

  const marcar = async (id) => {
    setMarcando(id)
    try {
      await alertasApi.marcarCumplida(id)
      toast.success('Alerta marcada como cumplida.')
      cargar()
    } catch { toast.error('Error al actualizar.') }
    finally { setMarcando(null) }
  }

  const recalcular = async () => {
    try {
      const r = await alertasApi.recalcular()
      toast.success(r.data.mensaje)
      cargar()
    } catch { toast.error('Error al recalcular.') }
  }

  // Genera un texto plano para compartir por WhatsApp/email
  const copiarListaAlertas = () => {
    const lineas = pendientes.map(a =>
      `• ${a.autoparte_nombre} — ${a.tipo_alerta} (${a.fecha_alerta ? format(new Date(a.fecha_alerta), 'dd/MM/yy') : ''})`
    )
    const texto = `⚠️ ALERTAS DE STOCK PENDIENTES — Autos El Prado\n${lineas.join('\n')}\n\nFecha del reporte: ${format(new Date(), 'dd/MM/yyyy HH:mm')}`
    navigator.clipboard.writeText(texto)
      .then(() => toast.success('Lista copiada al portapapeles.'))
      .catch(() => toast.error('No se pudo copiar. Usa CTRL+C manualmente.'))
  }

  const pendientes = alertas.filter(a => a.estado === 'Pendiente')
  const cumplidas  = alertas.filter(a => a.estado === 'Cumplida')

  return (
    <div>
      <PageHeader titulo="Alertas" subtitulo="Control de stock crítico">
        {esAdmin && (
          <button className="btn btn-secondary" onClick={recalcular}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <RefreshCw size={14} /> Recalcular
          </button>
        )}
      </PageHeader>

      {/* ── Banner informativo para empleados ─────────────────── */}
      {!esAdmin && pendientes.length > 0 && (
        <div style={{
          background: 'rgba(251,191,36,0.1)',
          border: '1px solid var(--amber)',
          borderRadius: '8px',
          padding: '1rem 1.2rem',
          marginBottom: '1.2rem',
          display: 'flex',
          gap: '1rem',
          alignItems: 'flex-start',
        }}>
          <PhoneCall size={22} style={{ color: 'var(--amber)', flexShrink: 0, marginTop: '2px' }} />
          <div>
            <div style={{ fontWeight: 700, marginBottom: '0.4rem', color: 'var(--amber)' }}>
              ¿Qué hago con estas alertas?
            </div>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.6 }}>
              Estas alertas requieren aprobación de un administrador para ser resueltas.
              {admins.length > 0
                ? <>
                    {' '}Comunica esta situación a tu supervisor:{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {admins.map(a => a.nombre).join(', ')}
                    </strong>.
                  </>
                : ' Comunica esta situación a tu supervisor o administrador del sistema.'
              }
            </p>
            <button className="btn btn-secondary btn-sm"
              onClick={copiarListaAlertas}
              style={{ marginTop: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}>
              <Copy size={13} /> Copiar lista de alertas (para WhatsApp / email)
            </button>
          </div>
        </div>
      )}

      {/* ── Métricas ─────────────────────────────────────────── */}
      <div className="grid-2" style={{ marginBottom: '1.5rem' }}>
        <MetricCard label="Alertas Pendientes" value={pendientes.length} icon={Bell}         acento="red"   />
        <MetricCard label="Alertas Cumplidas"  value={cumplidas.length}  icon={CheckCircle2} acento="green" />
      </div>

      {cargando ? <Spinner /> : (
        <>
          {/* ── Pendientes ───────────────────────────────────── */}
          <div className="card" style={{ marginBottom: '1.2rem' }}>
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Alertas Pendientes</span>
              {!esAdmin && pendientes.length > 0 && (
                <button className="btn btn-secondary btn-sm"
                  onClick={copiarListaAlertas}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem' }}>
                  <Copy size={12} /> Copiar
                </button>
              )}
            </div>

            {pendientes.length === 0
              ? <AlertBox tipo="success">✅ No hay alertas pendientes.</AlertBox>
              : pendientes.map(a => (
                <div key={a.id} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '0.7rem 0', borderBottom: '1px solid var(--border)',
                }}>
                  <div>
                    <div className="alert alert-error" style={{ display: 'inline-flex', gap: '0.6rem', alignItems: 'center', marginBottom: 0 }}>
                      <span>⚠️</span>
                      <strong>{a.autoparte_nombre}</strong>
                      <span style={{ opacity: 0.8 }}>— {a.tipo_alerta}</span>
                      <span style={{ fontSize: '0.78rem', opacity: 0.6 }}>
                        {a.fecha_alerta ? format(new Date(a.fecha_alerta), 'dd/MM/yy HH:mm') : ''}
                      </span>
                    </div>
                    {/* Para el empleado: mensaje claro de qué debe hacer */}
                    {!esAdmin && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', marginTop: '0.3rem', paddingLeft: '0.2rem' }}>
                        Informa a tu supervisor para gestionar el reabastecimiento.
                      </div>
                    )}
                  </div>
                  {esAdmin && (
                    <button className="btn btn-secondary btn-sm"
                      onClick={() => marcar(a.id)} disabled={marcando === a.id}
                      style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <CheckCircle2 size={13} /> Cumplida
                    </button>
                  )}
                </div>
              ))
            }
          </div>

          {/* ── Cumplidas ────────────────────────────────────── */}
          {cumplidas.length > 0 && (
            <div className="card">
              <div className="card-header">Alertas Cumplidas ({cumplidas.length})</div>
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr><th>Autoparte</th><th>Tipo</th><th>Fecha</th><th>Estado</th></tr>
                  </thead>
                  <tbody>
                    {cumplidas.map(a => (
                      <tr key={a.id}>
                        <td>{a.autoparte_nombre}</td>
                        <td className="muted">{a.tipo_alerta}</td>
                        <td className="muted">
                          {a.fecha_alerta ? format(new Date(a.fecha_alerta), 'dd/MM/yyyy') : '—'}
                        </td>
                        <td><Badge tipo={a.estado} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
