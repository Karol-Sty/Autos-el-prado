/**
 * pages/Auditoria.jsx
 */

import { useEffect, useState, useCallback } from 'react'
import { dashboardApi, usuariosApi } from '../api/client'
import { Spinner, EmptyState, PageHeader } from '../components/ui/Badge'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import { Search, Filter, X, Download, Trash2, ChevronLeft, ChevronRight } from 'lucide-react'

const FILTROS_VACÍOS = { usuario_id: '', accion: '', fecha_desde: '', fecha_hasta: '' }

export default function Auditoria() {
  const [registros,     setRegistros]     = useState([])
  const [acciones,      setAcciones]      = useState([])
  const [usuarios,      setUsuarios]      = useState([])
  const [cargando,      setCargando]      = useState(true)
  const [filtros,       setFiltros]       = useState(FILTROS_VACÍOS)
  const [limite,        setLimite]        = useState(100)
  const [skip,          setSkip]          = useState(0)
  const [hayMas,        setHayMas]        = useState(false)
  const [mostrarPanel,  setMostrarPanel]  = useState(false)

  // Modal archivar
  const [modalArchivar, setModalArchivar] = useState(false)
  const [diasArchivar,  setDiasArchivar]  = useState(365)
  const [archivando,    setArchivando]    = useState(false)

  const setFiltro = (k, v) => setFiltros(f => ({ ...f, [k]: v }))
  const limpiar   = ()     => { setFiltros(FILTROS_VACÍOS); setSkip(0) }
  const filtrosActivos = Object.values(filtros).filter(Boolean).length

  // Cargar opciones de filtros al montar
  useEffect(() => {
    Promise.all([
      dashboardApi.accionesAuditoria(),
      usuariosApi.listar(),
    ]).then(([a, u]) => {
      setAcciones(a.data || [])
      setUsuarios(u.data || [])
    }).catch(() => {})
  }, [])

  const cargar = useCallback((nuevoSkip = skip) => {
    setCargando(true)
    dashboardApi.auditoria({
      skip:        nuevoSkip,
      limit:       limite + 1,           // +1 para detectar si hay más páginas
      usuario_id:  filtros.usuario_id  || undefined,
      accion:      filtros.accion      || undefined,
      fecha_desde: filtros.fecha_desde || undefined,
      fecha_hasta: filtros.fecha_hasta || undefined,
    })
      .then(r => {
        const data = r.data
        setHayMas(data.length > limite)
        setRegistros(data.slice(0, limite))
        setSkip(nuevoSkip)
      })
      .finally(() => setCargando(false))
  }, [filtros, limite, skip])

  // Re-cargar cuando cambian filtros o límite (volver a página 1)
  useEffect(() => { cargar(0) }, [filtros, limite])  // eslint-disable-line react-hooks/exhaustive-deps

  const irPagina = (nuevoSkip) => cargar(nuevoSkip)

  const archivar = async () => {
    setArchivando(true)
    try {
      const { data } = await dashboardApi.archivarAuditoria(diasArchivar)
      toast.success(data.mensaje)
      setModalArchivar(false)
      cargar(0)
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Error al archivar.')
    } finally {
      setArchivando(false)
    }
  }

  const exportarCSV = () => {
    const cabecera = ['Fecha', 'Usuario', 'Acción', 'Detalle']
    const filas = registros.map(r => [
      r.fecha ? format(new Date(r.fecha), 'dd/MM/yyyy HH:mm') : '',
      r.usuario_nombre || 'Sistema',
      r.accion,
      (r.detalle || '').replace(/,/g, ';'),
    ])
    const csv  = [cabecera, ...filas].map(f => f.join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a'); a.href = url
    a.download = `auditoria_${format(new Date(), 'yyyyMMdd')}.csv`
    a.click(); URL.revokeObjectURL(url)
  }

  return (
    <div>
      <PageHeader titulo="Auditoría" subtitulo="Trazabilidad de acciones en el sistema">
        <div style={{ display: 'flex', gap: '0.6rem' }}>
          <button className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: 'var(--red)' }}
            onClick={() => setModalArchivar(true)}>
            <Trash2 size={13} /> Archivar
          </button>
          <button className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}
            onClick={exportarCSV}>
            <Download size={13} /> Exportar
          </button>
        </div>
      </PageHeader>

      {/* ── Barra de filtros ──────────────────────────────── */}
      <div style={{ display: 'flex', gap: '0.8rem', marginBottom: '0.8rem', flexWrap: 'wrap', alignItems: 'center' }}>

        {/* Dropdown de acciones (desde backend) */}
        <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
          <Search size={14} style={{ position: 'absolute', left: '0.8rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <select
            className="form-select"
            style={{ paddingLeft: '2.2rem' }}
            value={filtros.accion}
            onChange={e => setFiltro('accion', e.target.value)}
          >
            <option value="">Todas las acciones</option>
            {acciones.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>

        {/* Filtro por usuario */}
        <select
          className="form-select"
          style={{ width: '200px' }}
          value={filtros.usuario_id}
          onChange={e => setFiltro('usuario_id', e.target.value)}
        >
          <option value="">Todos los usuarios</option>
          {usuarios.map(u => <option key={u.id} value={u.id}>{u.nombre}</option>)}
        </select>

        {/* Toggle fechas */}
        <button
          className={`btn ${mostrarPanel || filtros.fecha_desde || filtros.fecha_hasta ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setMostrarPanel(v => !v)}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', whiteSpace: 'nowrap' }}
        >
          <Filter size={14} />
          Fechas
          {(filtros.fecha_desde || filtros.fecha_hasta) && (
            <span style={{ background: '#fff', color: 'var(--orange)', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 700, padding: '0 6px' }}>
              {[filtros.fecha_desde, filtros.fecha_hasta].filter(Boolean).length}
            </span>
          )}
        </button>

        {filtrosActivos > 0 && (
          <button className="btn btn-secondary btn-sm" onClick={limpiar}
            style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <X size={12} /> Limpiar
          </button>
        )}

        {/* Registros por página */}
        <select className="form-select" style={{ width: '110px' }} value={limite}
          onChange={e => setLimite(Number(e.target.value))}>
          {[50, 100, 200, 500].map(l => <option key={l} value={l}>{l} reg.</option>)}
        </select>
      </div>

      {/* Panel de fechas */}
      {mostrarPanel && (
        <div className="card" style={{ padding: '1rem 1.2rem', marginBottom: '1rem' }}>
          <div className="grid-2" style={{ gap: '0.8rem' }}>
            <div className="form-group">
              <label className="form-label">Fecha desde</label>
              <input type="date" className="form-input" value={filtros.fecha_desde}
                onChange={e => setFiltro('fecha_desde', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Fecha hasta</label>
              <input type="date" className="form-input" value={filtros.fecha_hasta}
                onChange={e => setFiltro('fecha_hasta', e.target.value)} />
            </div>
          </div>
        </div>
      )}

      {/* ── Contador + paginación ─────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
        <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          {cargando ? 'Cargando...' : `${registros.length} registros${hayMas ? ' (hay más)' : ''}`}
        </span>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          <button className="btn btn-secondary btn-sm" disabled={skip === 0}
            onClick={() => irPagina(Math.max(0, skip - limite))}
            style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <ChevronLeft size={14} /> Anterior
          </button>
          <button className="btn btn-secondary btn-sm" disabled={!hayMas}
            onClick={() => irPagina(skip + limite)}
            style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            Siguiente <ChevronRight size={14} />
          </button>
        </div>
      </div>

      {/* ── Tabla ─────────────────────────────────────────── */}
      {cargando ? <Spinner /> : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Usuario</th>
                  <th>Acción</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {registros.length === 0
                  ? <tr><td colSpan={4}><EmptyState mensaje="No hay registros con esos filtros." /></td></tr>
                  : registros.map(r => (
                    <tr key={r.id}>
                      <td className="muted" style={{ whiteSpace: 'nowrap' }}>
                        {r.fecha ? format(new Date(r.fecha), 'dd/MM/yyyy HH:mm') : '—'}
                      </td>
                      <td style={{ fontWeight: 500, whiteSpace: 'nowrap' }}>
                        {r.usuario_nombre || <span style={{ color: 'var(--text-dim)' }}>Sistema</span>}
                      </td>
                      <td style={{ fontFamily: 'var(--font-display)', color: 'var(--orange)', fontSize: '0.88rem', letterSpacing: '0.03em', whiteSpace: 'nowrap' }}>
                        {r.accion}
                      </td>
                      <td className="muted" style={{ fontSize: '0.83rem', maxWidth: '340px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {r.detalle || '—'}
                      </td>
                    </tr>
                  ))
                }
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Modal archivar ────────────────────────────────── */}
      {modalArchivar && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
        }}>
          <div className="card" style={{ width: '420px', maxWidth: '90vw' }}>
            <div className="card-header" style={{ color: 'var(--red)' }}>⚠️ Archivar registros de auditoría</div>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              Esta acción eliminará permanentemente los registros de auditoría más antiguos
              que el período seleccionado. Esta operación <strong>no se puede deshacer</strong>.
            </p>
            <div className="form-group" style={{ marginBottom: '1.2rem' }}>
              <label className="form-label">Eliminar registros con más de</label>
              <select className="form-select" value={diasArchivar}
                onChange={e => setDiasArchivar(Number(e.target.value))}>
                <option value={90}>90 días (3 meses)</option>
                <option value={180}>180 días (6 meses)</option>
                <option value={365}>365 días (1 año)</option>
                <option value={730}>730 días (2 años)</option>
              </select>
            </div>
            <div style={{ display: 'flex', gap: '0.8rem', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setModalArchivar(false)} disabled={archivando}>
                Cancelar
              </button>
              <button className="btn btn-primary" onClick={archivar} disabled={archivando}
                style={{ background: 'var(--red)', borderColor: 'var(--red)' }}>
                {archivando ? 'Archivando...' : 'Confirmar archivado'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
