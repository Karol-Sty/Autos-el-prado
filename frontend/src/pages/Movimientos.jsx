/**
 * pages/Movimientos.jsx
 *
 * Entradas y salidas del inventario.
 */
import { useEffect, useState } from 'react'
import { movimientosApi, autopartesApi } from '../api/client'
import { Badge } from '../components/ui/Badge'
import { Spinner, EmptyState, PageHeader } from '../components/ui/Badge'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import { SlidersHorizontal, ChevronDown, ChevronUp, X, AlertTriangle } from 'lucide-react'

const LIMITES = [25, 50, 100, 200, 500]

const FILTROS_AVANZADOS_VACIO = {
  fecha_desde: '',
  fecha_hasta: '',
  usuario:     '',
}

export default function Movimientos() {
  const [movimientos, setMovimientos] = useState([])
  const [autopartes,  setAutopartes]  = useState([])
  const [cargando,    setCargando]    = useState(true)
  const [form,        setForm]        = useState({ autoparte_id: '', tipo: 'Entrada', cantidad: 1, motivo: '' })
  const [guardando,   setGuardando]   = useState(false)

  // Confirmación de salida
  const [modalConfirm, setModalConfirm] = useState(false)
  const [pendiente,    setPendiente]    = useState(null)  // datos del movimiento a confirmar

  // Filtros básicos
  const [filtroTipo,  setFiltroTipo]  = useState('')
  const [filtroAp,    setFiltroAp]    = useState('')
  const [limite,      setLimite]      = useState(100)

  // Filtros avanzados
  const [mostrarAvanzada,  setMostrarAvanzada]  = useState(false)
  const [filtrosAvanzados, setFiltrosAvanzados] = useState(FILTROS_AVANZADOS_VACIO)

  const setFiltroA = (key, value) => setFiltrosAvanzados(f => ({ ...f, [key]: value }))
  const resetFiltrosAvanzados = () => setFiltrosAvanzados(FILTROS_AVANZADOS_VACIO)
  const filtrosActivosCount = Object.values(filtrosAvanzados).filter(v => v !== '').length

  // Autoparte seleccionada actualmente (para mostrar stock)
  const autoparteSeleccionada = autopartes.find(ap => String(ap.id) === String(form.autoparte_id))

  const cargar = () => {
    setCargando(true)
    Promise.all([
      movimientosApi.listar({
        limit:        limite,
        tipo:         filtroTipo || undefined,
        autoparte_id: filtroAp   || undefined,
        fecha_desde:  filtrosAvanzados.fecha_desde || undefined,
        fecha_hasta:  filtrosAvanzados.fecha_hasta || undefined,
      }),
      autopartesApi.listar({ limit: 500 }),
    ]).then(([m, ap]) => {
      setMovimientos(m.data)
      setAutopartes(ap.data)
      if (ap.data.length && !form.autoparte_id)
        setForm(f => ({ ...f, autoparte_id: ap.data[0].id }))
    }).finally(() => setCargando(false))
  }

  useEffect(() => { cargar() }, [filtroTipo, filtroAp, limite,
    filtrosAvanzados.fecha_desde, filtrosAvanzados.fecha_hasta])

  // ── Pre-validación antes de enviar ─────────────────────────

  const handleSubmit = (e) => {
    e.preventDefault()
    const cantidad = Number(form.cantidad)

    if (!form.autoparte_id) { toast.error('Selecciona una autoparte.'); return }
    if (cantidad < 1)        { toast.error('La cantidad debe ser al menos 1.'); return }

    if (form.tipo === 'Salida') {
      const stockActual = autoparteSeleccionada?.stock_actual ?? 0
      if (cantidad > stockActual) {
        toast.error(`Stock insuficiente. Disponible: ${stockActual} unidades.`)
        return
      }
      // Salida → pedir confirmación
      setPendiente({ ...form, autoparte_id: Number(form.autoparte_id), cantidad })
      setModalConfirm(true)
      return
    }

    // Entrada → registrar directamente (no es irreversible desde el punto de vista del stock)
    confirmarRegistro({ ...form, autoparte_id: Number(form.autoparte_id), cantidad })
  }

  const confirmarRegistro = async (datos) => {
    setModalConfirm(false)
    setPendiente(null)
    setGuardando(true)
    try {
      await movimientosApi.registrar(datos)
      toast.success('Movimiento registrado correctamente.')
      cargar()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Error al registrar.')
    } finally {
      setGuardando(false)
    }
  }

  const lista = movimientos.filter(m => {
    const { usuario } = filtrosAvanzados
    return !usuario || m.usuario_nombre?.toLowerCase().includes(usuario.toLowerCase())
  })

  return (
    <div>
      <PageHeader titulo="Movimientos" subtitulo="Entradas y salidas del inventario" />

      {/* ── Formulario ────────────────────────────────────────── */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">Registrar Movimiento</div>
        <form onSubmit={handleSubmit}>
          <div className="grid-3" style={{ marginBottom: '0.8rem' }}>
            <div className="form-group">
              <label className="form-label">Autoparte</label>
              <select className="form-select" value={form.autoparte_id}
                onChange={e => setForm(f => ({ ...f, autoparte_id: e.target.value }))}>
                {autopartes.map(ap => (
                  <option key={ap.id} value={ap.id}>{ap.nombre} ({ap.codigo})</option>
                ))}
              </select>
              {/* Stock disponible visible bajo el selector */}
              {autoparteSeleccionada && (
                <span style={{ fontSize: '0.75rem', color: autoparteSeleccionada.stock_actual === 0 ? 'var(--red)' : 'var(--text-muted)', marginTop: '0.3rem', display: 'block' }}>
                  Stock disponible: <strong>{autoparteSeleccionada.stock_actual}</strong> unidades
                </span>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Tipo</label>
              <select className="form-select" value={form.tipo}
                onChange={e => setForm(f => ({ ...f, tipo: e.target.value }))}>
                <option>Entrada</option>
                <option>Salida</option>
              </select>
              {form.tipo === 'Salida' && (
                <span style={{ fontSize: '0.75rem', color: 'var(--amber)', marginTop: '0.3rem', display: 'block' }}>
                  ⚠️ Las salidas se confirman antes de registrarse
                </span>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Cantidad</label>
              <input type="number" className="form-input" min={1}
                max={form.tipo === 'Salida' ? (autoparteSeleccionada?.stock_actual ?? 9999) : 9999}
                value={form.cantidad}
                onChange={e => setForm(f => ({ ...f, cantidad: e.target.value }))} />
            </div>
          </div>

          {/* Campo motivo (opcional pero útil para auditoría) */}
          <div className="form-group" style={{ marginBottom: '1rem' }}>
            <label className="form-label">Motivo <span style={{ color: 'var(--text-dim)' }}>(opcional)</span></label>
            <input className="form-input" placeholder="Ej: Venta a cliente, reposición de proveedor..."
              value={form.motivo} onChange={e => setForm(f => ({ ...f, motivo: e.target.value }))} />
          </div>

          <button className="btn btn-primary" type="submit" disabled={guardando}>
            {guardando ? 'Registrando...' : form.tipo === 'Salida' ? '⬇ Registrar Salida' : '⬆ Registrar Entrada'}
          </button>
        </form>
      </div>

      {/* ── Filtros básicos ─────────────────────────────────── */}
      <div style={{ display: 'flex', gap: '0.8rem', marginBottom: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <select className="form-select" style={{ width: '160px' }}
          value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)}>
          <option value="">Todos los tipos</option>
          <option>Entrada</option>
          <option>Salida</option>
        </select>

        <select className="form-select" style={{ flex: 1, minWidth: '200px' }}
          value={filtroAp} onChange={e => setFiltroAp(e.target.value)}>
          <option value="">Todas las autopartes</option>
          {autopartes.map(ap => <option key={ap.id} value={ap.id}>{ap.nombre}</option>)}
        </select>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', whiteSpace: 'nowrap' }}>
          <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Mostrar</span>
          <select className="form-select" style={{ width: '90px' }}
            value={limite} onChange={e => setLimite(Number(e.target.value))}>
            {LIMITES.map(l => <option key={l} value={l}>{l}</option>)}
          </select>
          <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>registros</span>
        </div>

        <button className={`btn ${mostrarAvanzada ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setMostrarAvanzada(v => !v)}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', whiteSpace: 'nowrap' }}>
          <SlidersHorizontal size={14} />
          Filtros avanzados
          {filtrosActivosCount > 0 && (
            <span style={{
              background: 'var(--orange)', color: '#fff', borderRadius: '999px',
              fontSize: '0.7rem', fontWeight: 700, padding: '0 6px', lineHeight: '1.6',
            }}>{filtrosActivosCount}</span>
          )}
          {mostrarAvanzada ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {/* ── Panel filtros avanzados ─────────────────────────── */}
      {mostrarAvanzada && (
        <div className="card" style={{ marginBottom: '1.2rem', padding: '1.2rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>Filtros avanzados</span>
            {filtrosActivosCount > 0 && (
              <button className="btn btn-secondary btn-sm" onClick={resetFiltrosAvanzados}
                style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem' }}>
                <X size={12} /> Limpiar filtros
              </button>
            )}
          </div>
          <div className="grid-3" style={{ gap: '0.8rem' }}>
            <div className="form-group">
              <label className="form-label">Fecha desde</label>
              <input type="date" className="form-input" value={filtrosAvanzados.fecha_desde}
                onChange={e => setFiltroA('fecha_desde', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Fecha hasta</label>
              <input type="date" className="form-input" value={filtrosAvanzados.fecha_hasta}
                onChange={e => setFiltroA('fecha_hasta', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Usuario</label>
              <input className="form-input" placeholder="Nombre del usuario"
                value={filtrosAvanzados.usuario}
                onChange={e => setFiltroA('usuario', e.target.value)} />
            </div>
          </div>
          {!cargando && (
            <div style={{ marginTop: '0.8rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {lista.length === movimientos.length
                ? `Mostrando ${movimientos.length} movimiento${movimientos.length !== 1 ? 's' : ''}`
                : `${lista.length} de ${movimientos.length} movimientos coinciden`}
            </div>
          )}
        </div>
      )}

      {/* ── Tabla ───────────────────────────────────────────── */}
      {cargando ? <Spinner /> : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th><th>Autoparte</th><th>Tipo</th>
                  <th>Cantidad</th><th>Stock Result.</th><th>Motivo</th><th>Usuario</th>
                </tr>
              </thead>
              <tbody>
                {lista.length === 0
                  ? <tr><td colSpan={7}><EmptyState mensaje="Sin movimientos registrados." /></td></tr>
                  : lista.map(m => (
                    <tr key={m.id}>
                      <td className="muted" style={{ whiteSpace: 'nowrap' }}>
                        {m.fecha ? format(new Date(m.fecha), 'dd/MM/yyyy HH:mm') : '—'}
                      </td>
                      <td style={{ fontWeight: 500 }}>{m.autoparte_nombre || m.autoparte_id}</td>
                      <td><Badge tipo={m.tipo} /></td>
                      <td style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', fontWeight: 700 }}>{m.cantidad}</td>
                      <td style={{ fontFamily: 'var(--font-display)', color: 'var(--text-muted)' }}>{m.stock_resultante}</td>
                      <td className="muted" style={{ fontSize: '0.82rem' }}>{m.motivo || '—'}</td>
                      <td className="muted">{m.usuario_nombre || '—'}</td>
                    </tr>
                  ))
                }
              </tbody>
            </table>
          </div>
          {lista.length > 0 && (
            <div style={{ padding: '0.6rem 1rem', borderTop: '1px solid var(--border)', fontSize: '0.78rem',
              color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
              <span>{lista.length} registro{lista.length !== 1 ? 's' : ''}</span>
              <span>
                {lista.filter(m => m.tipo === 'Entrada').length} entradas ·{' '}
                {lista.filter(m => m.tipo === 'Salida').length} salidas
              </span>
            </div>
          )}
        </div>
      )}

      {/* ── Modal confirmación de salida ─────────────────────── */}
      {modalConfirm && pendiente && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
        }}>
          <div className="card" style={{ width: '420px', maxWidth: '90vw' }}>
            <div className="card-header" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--amber)' }}>
              <AlertTriangle size={18} />
              Confirmar salida de inventario
            </div>

            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '1.2rem' }}>
              Estás a punto de registrar una salida. Esta acción <strong>reduce el stock</strong> de
              forma permanente y no puede deshacerse.
            </p>

            <div style={{ background: 'var(--bg-card2)', borderRadius: '6px', padding: '0.9rem', marginBottom: '1.2rem', fontSize: '0.88rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>Autoparte:</span>
                <span style={{ fontWeight: 600 }}>{autoparteSeleccionada?.nombre}</span>
                <span style={{ color: 'var(--text-muted)' }}>Cantidad a retirar:</span>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, color: 'var(--orange)', fontSize: '1.1rem' }}>{pendiente.cantidad} unidades</span>
                <span style={{ color: 'var(--text-muted)' }}>Stock actual:</span>
                <span style={{ fontWeight: 600 }}>{autoparteSeleccionada?.stock_actual} unidades</span>
                <span style={{ color: 'var(--text-muted)' }}>Stock resultante:</span>
                <span style={{ fontWeight: 600, color: (autoparteSeleccionada?.stock_actual - pendiente.cantidad) <= 0 ? 'var(--red)' : 'inherit' }}>
                  {autoparteSeleccionada?.stock_actual - pendiente.cantidad} unidades
                </span>
                {pendiente.motivo && <>
                  <span style={{ color: 'var(--text-muted)' }}>Motivo:</span>
                  <span>{pendiente.motivo}</span>
                </>}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.8rem', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary"
                onClick={() => { setModalConfirm(false); setPendiente(null) }}
                disabled={guardando}>
                Cancelar
              </button>
              <button className="btn btn-primary"
                onClick={() => confirmarRegistro(pendiente)}
                disabled={guardando}
                style={{ background: 'var(--orange)', borderColor: 'var(--orange)' }}>
                {guardando ? 'Registrando...' : 'Confirmar salida'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
