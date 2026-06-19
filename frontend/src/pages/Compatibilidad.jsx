/**
 * pages/Compatibilidad.jsx
 *
 * Gestión de compatibilidad estructurada de autopartes.
 *
 * Funciones:
 *  - Buscar autopartes compatibles con un vehículo (marca/modelo/año)
 *  - Ver/agregar/eliminar registros de compatibilidad por autoparte
 */

import { useEffect, useState } from 'react'
import { autopartesApi, compatibilidadApi } from '../api/client'
import { Spinner, EmptyState, PageHeader, Modal } from '../components/ui/Badge'
import { Badge } from '../components/ui/Badge'
import toast from 'react-hot-toast'
import { Search, Plus, Trash2, Car } from 'lucide-react'

export default function Compatibilidad() {
  // ── Búsqueda por vehículo ─────────────────────────────────
  const [busqueda,  setBusqueda]  = useState({ marca: '', modelo: '', anio: '' })
  const [resultados, setResultados] = useState([])
  const [buscando,   setBuscando]  = useState(false)
  const [buscado,    setBuscado]   = useState(false)

  // ── Gestión por autoparte ─────────────────────────────────
  const [autopartes,       setAutopartes]       = useState([])
  const [autoparteSel,     setAutoparteSel]     = useState('')
  const [compatibilidades, setCompatibilidades] = useState([])
  const [cargandoCompat,   setCargandoCompat]   = useState(false)
  const [modalAgregar,     setModalAgregar]     = useState(false)
  const [form, setForm] = useState({ marca: '', modelo: '', anio_desde: '', anio_hasta: '' })
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    autopartesApi.listar({ limit: 500 }).then(r => setAutopartes(r.data)).catch(() => {})
  }, [])

  const buscarCompatibles = async () => {
    if (!busqueda.marca || !busqueda.modelo || !busqueda.anio) {
      toast.error('Completa marca, modelo y año para buscar.')
      return
    }
    setBuscando(true)
    setBuscado(false)
    try {
      const r = await compatibilidadApi.buscar({
        marca: busqueda.marca,
        modelo: busqueda.modelo,
        anio: Number(busqueda.anio),
      })
      setResultados(r.data)
      setBuscado(true)
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Error en la búsqueda.')
    } finally {
      setBuscando(false)
    }
  }

  const cargarCompatibilidades = (id) => {
    if (!id) return
    setCargandoCompat(true)
    compatibilidadApi.listar(id)
      .then(r => setCompatibilidades(r.data))
      .catch(() => toast.error('Error cargando compatibilidades.'))
      .finally(() => setCargandoCompat(false))
  }

  const handleAutoparteChange = (id) => {
    setAutoparteSel(id)
    setCompatibilidades([])
    if (id) cargarCompatibilidades(id)
  }

  const handleAgregar = async (e) => {
    e.preventDefault()
    if (!autoparteSel) { toast.error('Selecciona una autoparte.'); return }
    setGuardando(true)
    try {
      await compatibilidadApi.agregar(autoparteSel, {
        marca:      form.marca.trim(),
        modelo:     form.modelo.trim(),
        anio_desde: Number(form.anio_desde),
        anio_hasta: Number(form.anio_hasta),
      })
      toast.success('Compatibilidad agregada.')
      setModalAgregar(false)
      setForm({ marca: '', modelo: '', anio_desde: '', anio_hasta: '' })
      cargarCompatibilidades(autoparteSel)
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Error al agregar.')
    } finally {
      setGuardando(false)
    }
  }

  const handleEliminar = async (compId) => {
    if (!window.confirm('¿Eliminar este registro de compatibilidad?')) return
    try {
      await compatibilidadApi.eliminar(autoparteSel, compId)
      toast.success('Compatibilidad eliminada.')
      cargarCompatibilidades(autoparteSel)
    } catch {
      toast.error('Error al eliminar.')
    }
  }

  return (
    <div>
      <PageHeader titulo="Compatibilidad" subtitulo="Gestión de compatibilidad estructurada por vehículo" />

      {/* ── Sección 1: Búsqueda por vehículo ─────────────── */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">
          <Car size={14} style={{ marginRight: '0.4rem' }} />
          Buscar piezas compatibles con un vehículo
        </div>
        <div className="grid-3" style={{ gap: '0.8rem', marginBottom: '1rem' }}>
          <div className="form-group">
            <label className="form-label">Marca *</label>
            <input className="form-input" placeholder="Ej: Toyota"
              value={busqueda.marca} onChange={e => setBusqueda(b => ({ ...b, marca: e.target.value }))} />
          </div>
          <div className="form-group">
            <label className="form-label">Modelo *</label>
            <input className="form-input" placeholder="Ej: Corolla"
              value={busqueda.modelo} onChange={e => setBusqueda(b => ({ ...b, modelo: e.target.value }))} />
          </div>
          <div className="form-group">
            <label className="form-label">Año *</label>
            <input type="number" className="form-input" placeholder="Ej: 2018" min="1900" max="2100"
              value={busqueda.anio} onChange={e => setBusqueda(b => ({ ...b, anio: e.target.value }))} />
          </div>
        </div>
        <button className="btn btn-primary" onClick={buscarCompatibles} disabled={buscando}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Search size={14} />
          {buscando ? 'Buscando...' : 'Buscar piezas compatibles'}
        </button>

        {buscado && (
          <div style={{ marginTop: '1rem' }}>
            {resultados.length === 0
              ? <EmptyState mensaje={`No se encontraron piezas compatibles con ${busqueda.marca} ${busqueda.modelo} ${busqueda.anio}.`} />
              : (
                <>
                  <div style={{ marginBottom: '0.6rem', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                    {resultados.length} pieza{resultados.length !== 1 ? 's' : ''} compatible{resultados.length !== 1 ? 's' : ''}
                  </div>
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>Código</th><th>Nombre</th><th>Categoría</th>
                          <th>Estado</th><th>Stock</th><th>Ubicación</th>
                        </tr>
                      </thead>
                      <tbody>
                        {resultados.map(ap => (
                          <tr key={ap.id}>
                            <td style={{ fontFamily: 'var(--font-display)', color: 'var(--orange)' }}>{ap.codigo}</td>
                            <td style={{ fontWeight: 500 }}>{ap.nombre}</td>
                            <td className="muted">{ap.categoria}</td>
                            <td><Badge tipo={ap.estado} /></td>
                            <td style={{ fontWeight: 700 }}>{ap.stock_actual}</td>
                            <td className="muted">{ap.ubicacion || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )
            }
          </div>
        )}
      </div>

      {/* ── Sección 2: Gestión de compatibilidades por autoparte ── */}
      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Gestionar compatibilidades de una autoparte</span>
          {autoparteSel && (
            <button className="btn btn-primary btn-sm" onClick={() => setModalAgregar(true)}
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Plus size={13} /> Agregar
            </button>
          )}
        </div>

        <div className="form-group" style={{ marginBottom: '1rem' }}>
          <label className="form-label">Seleccionar autoparte</label>
          <select className="form-select" value={autoparteSel} onChange={e => handleAutoparteChange(e.target.value)}>
            <option value="">— Selecciona una autoparte —</option>
            {autopartes.map(ap => (
              <option key={ap.id} value={ap.id}>{ap.codigo} — {ap.nombre}</option>
            ))}
          </select>
        </div>

        {autoparteSel && (
          cargandoCompat ? <Spinner /> :
          compatibilidades.length === 0
            ? <EmptyState mensaje="Sin compatibilidades registradas. Usa el botón Agregar para añadir la primera." />
            : (
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr><th>Marca</th><th>Modelo</th><th>Año desde</th><th>Año hasta</th><th>Acciones</th></tr>
                  </thead>
                  <tbody>
                    {compatibilidades.map(c => (
                      <tr key={c.id}>
                        <td style={{ fontWeight: 500 }}>{c.marca}</td>
                        <td>{c.modelo}</td>
                        <td className="muted">{c.anio_desde}</td>
                        <td className="muted">{c.anio_hasta}</td>
                        <td>
                          <button className="btn btn-danger btn-sm" onClick={() => handleEliminar(c.id)}>
                            <Trash2 size={12} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
        )}
      </div>

      {/* Modal agregar compatibilidad */}
      <Modal abierto={modalAgregar} onCerrar={() => setModalAgregar(false)} titulo="Agregar compatibilidad">
        <form onSubmit={handleAgregar}>
          <div className="grid-2" style={{ gap: '0.8rem', marginBottom: '1rem' }}>
            <div className="form-group">
              <label className="form-label">Marca *</label>
              <input className="form-input" required placeholder="Ej: Toyota"
                value={form.marca} onChange={e => setForm(f => ({ ...f, marca: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Modelo *</label>
              <input className="form-input" required placeholder="Ej: Corolla"
                value={form.modelo} onChange={e => setForm(f => ({ ...f, modelo: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Año desde *</label>
              <input type="number" className="form-input" required min="1900" max="2100" placeholder="Ej: 2015"
                value={form.anio_desde} onChange={e => setForm(f => ({ ...f, anio_desde: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Año hasta *</label>
              <input type="number" className="form-input" required min="1900" max="2100" placeholder="Ej: 2022"
                value={form.anio_hasta} onChange={e => setForm(f => ({ ...f, anio_hasta: e.target.value }))} />
            </div>
          </div>
          <button className="btn btn-primary btn-full" type="submit" disabled={guardando}>
            {guardando ? 'Guardando...' : 'Agregar compatibilidad'}
          </button>
        </form>
      </Modal>
    </div>
  )
}
