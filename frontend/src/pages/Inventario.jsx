/**
 * pages/Inventario.jsx
 * 
 * Gestión completa del inventario de autopartes.
 * Admin: crear, editar, eliminar. Empleado: solo consultar.
 *
 * Endpoints: GET /autopartes, POST /autopartes,
 *            PATCH /autopartes/:id, DELETE /autopartes/:id
 */

import { useEffect, useState } from 'react'
import { autopartesApi } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { Badge } from '../components/ui/Badge'
import { Spinner, EmptyState, PageHeader, Modal } from '../components/ui/Badge'
import toast from 'react-hot-toast'
import { Plus, Search, Pencil, Trash2, SlidersHorizontal, ChevronDown, ChevronUp, X } from 'lucide-react'

const CATEGORIAS = ['Motor','Transmisión','Carrocería','Eléctrico','Suspensión','Refrigeración','Dirección','Iluminación','Frenos','A/C','Otro']
const ESTADOS    = ['Bueno','Regular','Dañado']
const ESTADOS_STOCK = ['Normal','Stock bajo','Sin stock']

const FORM_VACIO = {
  nombre:'', categoria:'Motor', codigo:'', compatibilidad:'', ubicacion:'',
  estado:'Bueno', stock_actual:0, stock_minimo:2,
  marca_origen:'', modelo_origen:'', anio_origen:'', vin_origen:'',
}

const FILTROS_AVANZADOS_VACIO = {
  estado: '',
  estado_stock: '',
  marca_origen: '',
  modelo_origen: '',
  anio_desde: '',
  anio_hasta: '',
  ubicacion: '',
  vin_origen: '',
}

export default function Inventario() {
  const { esAdmin } = useAuth()
  const [autopartes, setAutopartes] = useState([])
  const [cargando,   setCargando]   = useState(true)
  const [busqueda,   setBusqueda]   = useState('')
  const [catFiltro,  setCatFiltro]  = useState('')
  const [modal,      setModal]      = useState(null) 
  const [seleccionada, setSeleccionada] = useState(null)
  const [form,       setForm]       = useState(FORM_VACIO)
  const [guardando,  setGuardando]  = useState(false)

  // — Búsqueda avanzada —
  const [mostrarAvanzada, setMostrarAvanzada] = useState(false)
  const [filtrosAvanzados, setFiltrosAvanzados] = useState(FILTROS_AVANZADOS_VACIO)

  const filtrosActivosCount = Object.values(filtrosAvanzados).filter(v => v !== '').length

  const resetFiltrosAvanzados = () => setFiltrosAvanzados(FILTROS_AVANZADOS_VACIO)

  const setFiltroA = (key, value) =>
    setFiltrosAvanzados(f => ({ ...f, [key]: value }))

  // Aplica los filtros avanzados localmente sobre los datos ya cargados
  const autopartesFiltradas = autopartes.filter(ap => {
    const { estado, estado_stock, marca_origen, modelo_origen,
            anio_desde, anio_hasta, ubicacion, vin_origen } = filtrosAvanzados

    if (estado       && ap.estado       !== estado)       return false
    if (estado_stock && ap.estado_stock !== estado_stock) return false
    if (marca_origen && !ap.marca_origen?.toLowerCase().includes(marca_origen.toLowerCase())) return false
    if (modelo_origen && !ap.modelo_origen?.toLowerCase().includes(modelo_origen.toLowerCase())) return false
    if (anio_desde   && Number(ap.anio_origen) < Number(anio_desde)) return false
    if (anio_hasta   && Number(ap.anio_origen) > Number(anio_hasta)) return false
    if (ubicacion    && !ap.ubicacion?.toLowerCase().includes(ubicacion.toLowerCase())) return false
    if (vin_origen   && !ap.vin_origen?.toLowerCase().includes(vin_origen.toLowerCase())) return false
    return true
  })

  const cargar = () => {
    setCargando(true)
    autopartesApi.listar({ busqueda: busqueda || undefined, categoria: catFiltro || undefined })
      .then(r => setAutopartes(r.data))
      .finally(() => setCargando(false))
  }

  useEffect(() => { cargar() }, [busqueda, catFiltro])

  const abrirCrear = () => { setForm(FORM_VACIO); setModal('crear') }
  const abrirEditar = (ap) => {
    setSeleccionada(ap)
    setForm({ ...ap })
    setModal('editar')
  }
  const abrirEliminar = (ap) => { setSeleccionada(ap); setModal('eliminar') }
  const cerrar = () => { setModal(null); setSeleccionada(null) }

  const handleGuardar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    try {
      if (modal === 'crear') {
        await autopartesApi.crear(form)
        toast.success('Autoparte registrada.')
      } else {
        await autopartesApi.editar(seleccionada.id, form)
        toast.success('Autoparte actualizada.')
      }
      cerrar(); cargar()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Error al guardar.')
    } finally { setGuardando(false) }
  }

  const handleEliminar = async () => {
    setGuardando(true)
    try {
      await autopartesApi.eliminar(seleccionada.id)
      toast.success('Autoparte eliminada.')
      cerrar(); cargar()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'No se puede eliminar.')
    } finally { setGuardando(false) }
  }

  const campo = (key, label, type = 'text', opts = {}) => (
    <div className="form-group">
      <label className="form-label">{label}</label>
      {opts.as === 'select'
        ? <select className="form-select" value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}>
            {opts.opciones.map(o => <option key={o}>{o}</option>)}
          </select>
        : <input type={type} className="form-input" value={form[key]} min={opts.min}
            onChange={e => setForm(f => ({ ...f, [key]: type === 'number' ? Number(e.target.value) : e.target.value }))}
            placeholder={opts.placeholder || ''} required={opts.required}
          />
      }
    </div>
  )

  return (
    <div>
      <PageHeader titulo="Inventario" subtitulo="Autopartes registradas en el sistema">
        {esAdmin && <button className="btn btn-primary" onClick={abrirCrear}><Plus size={15} /> Nueva Autoparte</button>}
      </PageHeader>

      {/* ── Filtros básicos ── */}
      <div style={{ display: 'flex', gap: '0.8rem', marginBottom: '0.6rem', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
          <Search size={14} style={{ position: 'absolute', left: '0.8rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input className="form-input" placeholder="Buscar por nombre, código, marca..." style={{ paddingLeft: '2.2rem' }}
            value={busqueda} onChange={e => setBusqueda(e.target.value)} />
        </div>
        <select className="form-select" style={{ width: '180px' }} value={catFiltro} onChange={e => setCatFiltro(e.target.value)}>
          <option value="">Todas las categorías</option>
          {CATEGORIAS.map(c => <option key={c}>{c}</option>)}
        </select>

        {/* Botón búsqueda avanzada */}
        <button
          className={`btn ${mostrarAvanzada ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setMostrarAvanzada(v => !v)}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', whiteSpace: 'nowrap' }}
        >
          <SlidersHorizontal size={14} />
          Búsqueda avanzada
          {filtrosActivosCount > 0 && (
            <span style={{
              background: 'var(--orange)', color: '#fff', borderRadius: '999px',
              fontSize: '0.7rem', fontWeight: 700, padding: '0 6px', lineHeight: '1.6',
            }}>
              {filtrosActivosCount}
            </span>
          )}
          {mostrarAvanzada ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {/* ── Panel búsqueda avanzada ── */}
      {mostrarAvanzada && (
        <div className="card" style={{ marginBottom: '1.2rem', padding: '1.2rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>Filtros avanzados</span>
            {filtrosActivosCount > 0 && (
              <button
                className="btn btn-secondary btn-sm"
                onClick={resetFiltrosAvanzados}
                style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem' }}
              >
                <X size={12} /> Limpiar filtros
              </button>
            )}
          </div>

          <div className="grid-2" style={{ gap: '0.8rem' }}>

            {/* Estado de la pieza */}
            <div className="form-group">
              <label className="form-label">Estado de la pieza</label>
              <select className="form-select" value={filtrosAvanzados.estado}
                onChange={e => setFiltroA('estado', e.target.value)}>
                <option value="">Cualquier estado</option>
                {ESTADOS.map(e => <option key={e}>{e}</option>)}
              </select>
            </div>

            {/* Nivel de stock */}
            <div className="form-group">
              <label className="form-label">Nivel de stock</label>
              <select className="form-select" value={filtrosAvanzados.estado_stock}
                onChange={e => setFiltroA('estado_stock', e.target.value)}>
                <option value="">Cualquier nivel</option>
                {ESTADOS_STOCK.map(e => <option key={e}>{e}</option>)}
              </select>
            </div>

            {/* Marca de origen */}
            <div className="form-group">
              <label className="form-label">Marca de origen</label>
              <input className="form-input" placeholder="Ej: Chevrolet"
                value={filtrosAvanzados.marca_origen}
                onChange={e => setFiltroA('marca_origen', e.target.value)} />
            </div>

            {/* Modelo de origen */}
            <div className="form-group">
              <label className="form-label">Modelo de origen</label>
              <input className="form-input" placeholder="Ej: Spark"
                value={filtrosAvanzados.modelo_origen}
                onChange={e => setFiltroA('modelo_origen', e.target.value)} />
            </div>

            {/* Rango de año */}
            <div className="form-group">
              <label className="form-label">Año desde</label>
              <input type="number" className="form-input" placeholder="Ej: 2015" min="1900" max="2100"
                value={filtrosAvanzados.anio_desde}
                onChange={e => setFiltroA('anio_desde', e.target.value)} />
            </div>

            <div className="form-group">
              <label className="form-label">Año hasta</label>
              <input type="number" className="form-input" placeholder="Ej: 2024" min="1900" max="2100"
                value={filtrosAvanzados.anio_hasta}
                onChange={e => setFiltroA('anio_hasta', e.target.value)} />
            </div>

            {/* Ubicación */}
            <div className="form-group">
              <label className="form-label">Ubicación en bodega</label>
              <input className="form-input" placeholder="Ej: Estante A3"
                value={filtrosAvanzados.ubicacion}
                onChange={e => setFiltroA('ubicacion', e.target.value)} />
            </div>

            {/* VIN / Placa */}
            <div className="form-group">
              <label className="form-label">VIN / Placa</label>
              <input className="form-input" placeholder="Ej: 1G1JC5SH…"
                value={filtrosAvanzados.vin_origen}
                onChange={e => setFiltroA('vin_origen', e.target.value)} />
            </div>

          </div>

          {/* Resumen de resultados */}
          {!cargando && (
            <div style={{ marginTop: '0.8rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {autopartesFiltradas.length === autopartes.length
                ? `Mostrando ${autopartes.length} autopart${autopartes.length !== 1 ? 'es' : 'e'}`
                : `${autopartesFiltradas.length} de ${autopartes.length} autopartes coinciden con los filtros`
              }
            </div>
          )}
        </div>
      )}

      {/* ── Tabla ── */}
      {cargando ? <Spinner /> : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Código</th><th>Nombre</th><th>Categoría</th>
                  <th>Origen</th><th>Estado</th><th>Stock</th><th>Stock Mín.</th>
                  <th>Nivel</th><th>Ubicación</th>
                  {esAdmin && <th>Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {autopartesFiltradas.length === 0
                  ? <tr><td colSpan={esAdmin ? 10 : 9}><EmptyState mensaje="No hay autopartes que coincidan con los filtros." /></td></tr>
                  : autopartesFiltradas.map(ap => (
                    <tr key={ap.id}>
                      <td style={{ fontFamily: 'var(--font-display)', color: 'var(--orange)', fontSize: '0.9rem' }}>{ap.codigo}</td>
                      <td style={{ fontWeight: 500 }}>{ap.nombre}</td>
                      <td className="muted">{ap.categoria}</td>
                      <td className="muted">{ap.marca_origen} {ap.modelo_origen} {ap.anio_origen}</td>
                      <td><Badge tipo={ap.estado} /></td>
                      <td style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 700 }}>{ap.stock_actual}</td>
                      <td className="muted">{ap.stock_minimo}</td>
                      <td><Badge tipo={ap.estado_stock} /></td>
                      <td className="muted">{ap.ubicacion}</td>
                      {esAdmin && (
                        <td>
                          <div style={{ display: 'flex', gap: '0.4rem' }}>
                            <button className="btn btn-secondary btn-sm" onClick={() => abrirEditar(ap)}><Pencil size={12} /></button>
                            <button className="btn btn-danger btn-sm"    onClick={() => abrirEliminar(ap)}><Trash2 size={12} /></button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                }
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Crear / Editar */}
      <Modal abierto={modal === 'crear' || modal === 'editar'} onCerrar={cerrar}
        titulo={modal === 'crear' ? 'Nueva Autoparte' : 'Editar Autoparte'}>
        <form onSubmit={handleGuardar}>
          <div className="card-header" style={{ fontSize: '0.85rem', marginBottom: '0.8rem' }}>Datos de la pieza</div>
          <div className="grid-2" style={{ marginBottom: '0.8rem' }}>
            {campo('nombre', 'Nombre *', 'text', { required: true })}
            {campo('codigo', 'Código *', 'text', { required: true })}
            {campo('categoria', 'Categoría', 'text', { as: 'select', opciones: CATEGORIAS })}
            {campo('estado', 'Estado', 'text', { as: 'select', opciones: ESTADOS })}
            {campo('ubicacion', 'Ubicación en bodega')}
            {campo('compatibilidad', 'Compatibilidad conocida')}
            {campo('stock_actual', 'Stock inicial', 'number', { min: 0 })}
            {campo('stock_minimo', 'Stock mínimo', 'number', { min: 0 })}
          </div>

          <div className="card-header" style={{ fontSize: '0.85rem', marginBottom: '0.8rem' }}>Vehículo de origen</div>
          <div className="grid-2" style={{ marginBottom: '1.2rem' }}>
            {campo('marca_origen', 'Marca *', 'text', { required: true, placeholder: 'Ej: Chevrolet' })}
            {campo('modelo_origen', 'Modelo *', 'text', { required: true, placeholder: 'Ej: Spark' })}
            {campo('anio_origen', 'Año *', 'text', { required: true, placeholder: 'Ej: 2020' })}
            {campo('vin_origen', 'VIN / Placa', 'text', { placeholder: 'Ej: 1G1JC5SH…' })}
          </div>

          <button className="btn btn-primary btn-full" type="submit" disabled={guardando}>
            {guardando ? 'Guardando...' : modal === 'crear' ? 'Registrar Autoparte' : 'Guardar Cambios'}
          </button>
        </form>
      </Modal>

      {/* Modal Eliminar */}
      <Modal abierto={modal === 'eliminar'} onCerrar={cerrar} titulo="Confirmar Eliminación">
        <div className="alert alert-error" style={{ marginBottom: '1.2rem' }}>
          ⚠️ Estás por eliminar permanentemente: <strong>{seleccionada?.nombre}</strong>
          <br /><span style={{ fontSize: '0.82rem', opacity: 0.8 }}>
            Origen: {seleccionada?.marca_origen} {seleccionada?.modelo_origen} {seleccionada?.anio_origen}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '0.8rem' }}>
          <button className="btn btn-secondary btn-full" onClick={cerrar}>Cancelar</button>
          <button className="btn btn-danger btn-full" onClick={handleEliminar} disabled={guardando}>
            {guardando ? 'Eliminando...' : 'Confirmar Eliminación'}
          </button>
        </div>
      </Modal>
    </div>
  )
}
