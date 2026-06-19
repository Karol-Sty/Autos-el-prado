/**
 * pages/Historial.jsx
 * 
 * Módulo de historial y exportación — Admin y Empleado.
 *
 * Secciones:
 *   1. Movimientos históricos  → /api/movimientos  (filtros + export)
 *   2. Inventario completo     → /api/autopartes   (filtros + export)
 *   3. Predicciones IA         → /api/predicciones (export)
 *
 * Exportación: CSV (nativo) y Excel (SheetJS / xlsx)
 */

import { useEffect, useState, useCallback } from 'react'
import * as XLSX from 'xlsx'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import {
  FileSpreadsheet, FileText,
  SlidersHorizontal, ChevronDown, ChevronUp,
  X, RefreshCw, History, Package, Brain,
} from 'lucide-react'
import { movimientosApi, autopartesApi, prediccionesApi } from '../api/client'
import { Badge } from '../components/ui/Badge'
import { Spinner, EmptyState, PageHeader } from '../components/ui/Badge'

// ── Constantes ────────────────────────────────────────────────────────────────

const CATEGORIAS = ['Motor','Transmisión','Carrocería','Eléctrico','Suspensión',
                    'Refrigeración','Dirección','Iluminación','Frenos','A/C','Otro']
const LIMITES    = [50, 100, 200, 500]
const TABS       = [
  { id: 'movimientos',  label: 'Movimientos',     icon: History  },
  { id: 'inventario',   label: 'Inventario',      icon: Package  },
  { id: 'predicciones', label: 'Predicciones IA', icon: Brain    },
]

// ── Helpers de exportación ────────────────────────────────────────────────────

function descargarCSV(filas, nombre) {
  if (!filas.length) return
  const encabezados = Object.keys(filas[0])
  const contenido = [
    encabezados.join(','),
    ...filas.map(f =>
      encabezados.map(h => {
        const val = f[h] ?? ''
        return String(val).includes(',') ? `"${val}"` : val
      }).join(',')
    ),
  ].join('\n')
  const blob = new Blob(['\uFEFF' + contenido], { type: 'text/csv;charset=utf-8;' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href     = url
  a.download = `${nombre}_${format(new Date(), 'yyyy-MM-dd')}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function descargarExcel(filas, nombre, hoja = 'Datos') {
  if (!filas.length) return
  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.json_to_sheet(filas)
  const anchos = Object.keys(filas[0]).map(k => ({
    wch: Math.max(k.length, ...filas.map(f => String(f[k] ?? '').length)) + 2,
  }))
  ws['!cols'] = anchos
  XLSX.utils.book_append_sheet(wb, ws, hoja)
  XLSX.writeFile(wb, `${nombre}_${format(new Date(), 'yyyy-MM-dd')}.xlsx`)
}

// ── Botones de exportación ────────────────────────────────────────────────────

function BotonesExport({ datos, nombre, hoja, cargando }) {
  const disabled = cargando || !datos.length
  return (
    <div style={{ display: 'flex', gap: '0.5rem' }}>
      <button
        className="btn btn-secondary btn-sm"
        disabled={disabled}
        onClick={() => descargarCSV(datos, nombre)}
        style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
        title="Exportar CSV"
      >
        <FileText size={13} /> CSV
      </button>
      <button
        className="btn btn-secondary btn-sm"
        disabled={disabled}
        onClick={() => descargarExcel(datos, nombre, hoja)}
        style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--green)' }}
        title="Exportar Excel"
      >
        <FileSpreadsheet size={13} /> Excel
      </button>
    </div>
  )
}

// ── Panel de filtros avanzados ────────────────────────────────────────────────

function PanelFiltros({ abierto, onToggle, count, onLimpiar, children }) {
  return (
    <>
      <button
        className={`btn ${abierto ? 'btn-primary' : 'btn-secondary'} btn-sm`}
        onClick={onToggle}
        style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', whiteSpace: 'nowrap' }}
      >
        <SlidersHorizontal size={13} />
        Filtros
        {count > 0 && (
          <span style={{
            background: 'var(--orange)', color: '#fff', borderRadius: '999px',
            fontSize: '0.68rem', fontWeight: 700, padding: '0 5px', lineHeight: '1.7',
          }}>{count}</span>
        )}
        {abierto ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
      </button>

      {abierto && (
        <div className="card" style={{ padding: '1rem', marginTop: '0.6rem', marginBottom: '0.8rem', width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
            <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Filtros avanzados</span>
            {count > 0 && (
              <button className="btn btn-secondary btn-sm" onClick={onLimpiar}
                style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.75rem' }}>
                <X size={11} /> Limpiar
              </button>
            )}
          </div>
          {children}
        </div>
      )}
    </>
  )
}


// ══════════════════════════════════════════════════════════════════════════════
// Movimientos
// ══════════════════════════════════════════════════════════════════════════════

function SeccionMovimientos() {
  const [datos,      setDatos]      = useState([])
  const [autopartes, setAutopartes] = useState([])
  const [cargando,   setCargando]   = useState(true)
  const [limite,     setLimite]     = useState(100)
  const [filtros,    setFiltros]    = useState({
    tipo: '', autoparte_id: '', fecha_desde: '', fecha_hasta: '',
  })
  const [filtrosLocales, setFiltrosLocales] = useState({ usuario: '' })
  const [panelAbierto,   setPanelAbierto]   = useState(false)

  const setF  = (k, v) => setFiltros(f => ({ ...f, [k]: v }))
  const setFL = (k, v) => setFiltrosLocales(f => ({ ...f, [k]: v }))

  const conteoFiltros = Object.values({ ...filtros, ...filtrosLocales }).filter(v => v !== '').length

  const cargar = useCallback(() => {
    setCargando(true)
    Promise.all([
      movimientosApi.listar({
        limit:        limite,
        tipo:         filtros.tipo         || undefined,
        autoparte_id: filtros.autoparte_id || undefined,
        fecha_desde:  filtros.fecha_desde  || undefined,
        fecha_hasta:  filtros.fecha_hasta  || undefined,
      }),
      autopartesApi.listar({ limit: 500 }),
    ]).then(([m, ap]) => {
      setDatos(m.data)
      setAutopartes(ap.data)
    }).finally(() => setCargando(false))
  }, [limite, filtros])

  useEffect(() => { cargar() }, [cargar])

  const lista = datos.filter(m => {
    if (filtrosLocales.usuario &&
        !m.usuario_nombre?.toLowerCase().includes(filtrosLocales.usuario.toLowerCase()))
      return false
    return true
  })

  const paraExportar = lista.map(m => ({
    'Fecha':            m.fecha ? format(new Date(m.fecha), 'dd/MM/yyyy HH:mm') : '',
    'Autoparte':        m.autoparte_nombre || m.autoparte_id,
    'Tipo':             m.tipo,
    'Cantidad':         m.cantidad,
    'Stock resultante': m.stock_resultante,
    'Usuario':          m.usuario_nombre || '',
  }))

  const limpiar = () => {
    setFiltros({ tipo: '', autoparte_id: '', fecha_desde: '', fecha_hasta: '' })
    setFiltrosLocales({ usuario: '' })
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <select className="form-select" style={{ width: '150px' }}
          value={filtros.tipo} onChange={e => setF('tipo', e.target.value)}>
          <option value="">Todos los tipos</option>
          <option>Entrada</option><option>Salida</option>
        </select>

        <select className="form-select" style={{ flex: 1, minWidth: '180px' }}
          value={filtros.autoparte_id} onChange={e => setF('autoparte_id', e.target.value)}>
          <option value="">Todas las autopartes</option>
          {autopartes.map(ap => <option key={ap.id} value={ap.id}>{ap.nombre}</option>)}
        </select>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', whiteSpace: 'nowrap' }}>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Mostrar</span>
          <select className="form-select" style={{ width: '80px' }}
            value={limite} onChange={e => setLimite(Number(e.target.value))}>
            {LIMITES.map(l => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>

        <PanelFiltros abierto={panelAbierto} onToggle={() => setPanelAbierto(v => !v)}
          count={conteoFiltros} onLimpiar={limpiar}>
          <div className="grid-3" style={{ gap: '0.7rem' }}>
            <div className="form-group">
              <label className="form-label">Fecha desde</label>
              <input type="date" className="form-input"
                value={filtros.fecha_desde} onChange={e => setF('fecha_desde', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Fecha hasta</label>
              <input type="date" className="form-input"
                value={filtros.fecha_hasta} onChange={e => setF('fecha_hasta', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Usuario</label>
              <input className="form-input" placeholder="Nombre del usuario"
                value={filtrosLocales.usuario} onChange={e => setFL('usuario', e.target.value)} />
            </div>
          </div>
          {!cargando && (
            <p style={{ marginTop: '0.6rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {lista.length === datos.length
                ? `${datos.length} registro${datos.length !== 1 ? 's' : ''}`
                : `${lista.length} de ${datos.length} coinciden`}
            </p>
          )}
        </PanelFiltros>

        <BotonesExport datos={paraExportar} nombre="movimientos_historial" hoja="Movimientos" cargando={cargando} />

        <button className="btn btn-secondary btn-sm" onClick={cargar}
          style={{ display: 'flex', alignItems: 'center' }}>
          <RefreshCw size={12} />
        </button>
      </div>

      {cargando ? <Spinner /> : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th><th>Autoparte</th><th>Tipo</th>
                  <th>Cantidad</th><th>Stock Result.</th><th>Usuario</th>
                </tr>
              </thead>
              <tbody>
                {lista.length === 0
                  ? <tr><td colSpan={6}><EmptyState mensaje="Sin movimientos en el período seleccionado." /></td></tr>
                  : lista.map(m => (
                    <tr key={m.id}>
                      <td className="muted">{m.fecha ? format(new Date(m.fecha), 'dd/MM/yyyy HH:mm') : '—'}</td>
                      <td style={{ fontWeight: 500 }}>{m.autoparte_nombre || m.autoparte_id}</td>
                      <td><Badge tipo={m.tipo} /></td>
                      <td style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', fontWeight: 700 }}>{m.cantidad}</td>
                      <td style={{ fontFamily: 'var(--font-display)', color: 'var(--text-muted)' }}>{m.stock_resultante}</td>
                      <td className="muted">{m.usuario_nombre || '—'}</td>
                    </tr>
                  ))
                }
              </tbody>
            </table>
          </div>
          {lista.length > 0 && (
            <div style={{ padding: '0.5rem 1rem', borderTop: '1px solid var(--border)', fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
              <span>{lista.length} registro{lista.length !== 1 ? 's' : ''}</span>
              <span>
                {lista.filter(m => m.tipo === 'Entrada').length} entradas ·{' '}
                {lista.filter(m => m.tipo === 'Salida').length} salidas
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}


// ══════════════════════════════════════════════════════════════════════════════
// Inventario
// ══════════════════════════════════════════════════════════════════════════════

function SeccionInventario() {
  const [datos,    setDatos]    = useState([])
  const [cargando, setCargando] = useState(true)
  const [filtros,  setFiltros]  = useState({
    busqueda: '', categoria: '', estado: '', estado_stock: '',
    marca_origen: '', anio_desde: '', anio_hasta: '',
  })
  const [panelAbierto, setPanelAbierto] = useState(false)

  const setF = (k, v) => setFiltros(f => ({ ...f, [k]: v }))
  const conteoFiltros = Object.values(filtros).filter(v => v !== '').length

  const cargar = useCallback(() => {
    setCargando(true)
    autopartesApi.listar({ limit: 500 })
      .then(r => setDatos(r.data))
      .finally(() => setCargando(false))
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const lista = datos.filter(ap => {
    const { busqueda, categoria, estado, estado_stock, marca_origen, anio_desde, anio_hasta } = filtros
    if (busqueda     && !`${ap.nombre} ${ap.codigo} ${ap.marca_origen}`.toLowerCase().includes(busqueda.toLowerCase())) return false
    if (categoria    && ap.categoria    !== categoria)    return false
    if (estado       && ap.estado       !== estado)       return false
    if (estado_stock && ap.estado_stock !== estado_stock) return false
    if (marca_origen && !ap.marca_origen?.toLowerCase().includes(marca_origen.toLowerCase())) return false
    if (anio_desde   && Number(ap.anio_origen) < Number(anio_desde)) return false
    if (anio_hasta   && Number(ap.anio_origen) > Number(anio_hasta)) return false
    return true
  })

  const paraExportar = lista.map(ap => ({
    'Código':         ap.codigo,
    'Nombre':         ap.nombre,
    'Categoría':      ap.categoria,
    'Estado pieza':   ap.estado,
    'Stock actual':   ap.stock_actual,
    'Stock mínimo':   ap.stock_minimo,
    'Nivel stock':    ap.estado_stock,
    'Marca origen':   ap.marca_origen || '',
    'Modelo origen':  ap.modelo_origen || '',
    'Año origen':     ap.anio_origen || '',
    'VIN / Placa':    ap.vin_origen || '',
    'Compatibilidad': ap.compatibilidad || '',
    'Ubicación':      ap.ubicacion || '',
    'Creado en':      ap.creado_en ? format(new Date(ap.creado_en), 'dd/MM/yyyy') : '',
  }))

  const limpiar = () => setFiltros({ busqueda:'', categoria:'', estado:'', estado_stock:'', marca_origen:'', anio_desde:'', anio_hasta:'' })

  return (
    <div>
      <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="form-input" placeholder="Buscar por nombre, código, marca..."
          style={{ flex: 1, minWidth: '200px' }}
          value={filtros.busqueda} onChange={e => setF('busqueda', e.target.value)} />

        <select className="form-select" style={{ width: '160px' }}
          value={filtros.categoria} onChange={e => setF('categoria', e.target.value)}>
          <option value="">Todas las categorías</option>
          {CATEGORIAS.map(c => <option key={c}>{c}</option>)}
        </select>

        <PanelFiltros abierto={panelAbierto} onToggle={() => setPanelAbierto(v => !v)}
          count={conteoFiltros} onLimpiar={limpiar}>
          <div className="grid-3" style={{ gap: '0.7rem' }}>
            <div className="form-group">
              <label className="form-label">Estado de la pieza</label>
              <select className="form-select" value={filtros.estado} onChange={e => setF('estado', e.target.value)}>
                <option value="">Cualquiera</option>
                {['Bueno','Regular','Dañado'].map(e => <option key={e}>{e}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Nivel de stock</label>
              <select className="form-select" value={filtros.estado_stock} onChange={e => setF('estado_stock', e.target.value)}>
                <option value="">Cualquiera</option>
                {['Normal','Stock bajo','Sin stock'].map(e => <option key={e}>{e}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Marca de origen</label>
              <input className="form-input" placeholder="Ej: Chevrolet"
                value={filtros.marca_origen} onChange={e => setF('marca_origen', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Año desde</label>
              <input type="number" className="form-input" placeholder="Ej: 2015"
                value={filtros.anio_desde} onChange={e => setF('anio_desde', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Año hasta</label>
              <input type="number" className="form-input" placeholder="Ej: 2024"
                value={filtros.anio_hasta} onChange={e => setF('anio_hasta', e.target.value)} />
            </div>
          </div>
          {!cargando && (
            <p style={{ marginTop: '0.6rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {lista.length === datos.length
                ? `${datos.length} autoparte${datos.length !== 1 ? 's' : ''}`
                : `${lista.length} de ${datos.length} coinciden`}
            </p>
          )}
        </PanelFiltros>

        <BotonesExport datos={paraExportar} nombre="inventario_completo" hoja="Inventario" cargando={cargando} />

        <button className="btn btn-secondary btn-sm" onClick={cargar}
          style={{ display: 'flex', alignItems: 'center' }}>
          <RefreshCw size={12} />
        </button>
      </div>

      {cargando ? <Spinner /> : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Código</th><th>Nombre</th><th>Categoría</th><th>Origen</th>
                  <th>Estado</th><th>Stock</th><th>Mín.</th><th>Nivel</th><th>Ubicación</th>
                </tr>
              </thead>
              <tbody>
                {lista.length === 0
                  ? <tr><td colSpan={9}><EmptyState mensaje="Sin autopartes que coincidan." /></td></tr>
                  : lista.map(ap => (
                    <tr key={ap.id}>
                      <td style={{ fontFamily: 'var(--font-display)', color: 'var(--orange)', fontSize: '0.88rem' }}>{ap.codigo}</td>
                      <td style={{ fontWeight: 500 }}>{ap.nombre}</td>
                      <td className="muted">{ap.categoria}</td>
                      <td className="muted">{ap.marca_origen} {ap.modelo_origen} {ap.anio_origen}</td>
                      <td><Badge tipo={ap.estado} /></td>
                      <td style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.05rem' }}>{ap.stock_actual}</td>
                      <td className="muted">{ap.stock_minimo}</td>
                      <td><Badge tipo={ap.estado_stock} /></td>
                      <td className="muted">{ap.ubicacion || '—'}</td>
                    </tr>
                  ))
                }
              </tbody>
            </table>
          </div>
          {lista.length > 0 && (
            <div style={{ padding: '0.5rem 1rem', borderTop: '1px solid var(--border)', fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
              <span>{lista.length} autoparte{lista.length !== 1 ? 's' : ''}</span>
              <span>
                Normal: {lista.filter(a => a.estado_stock === 'Normal').length} ·{' '}
                Bajo: {lista.filter(a => a.estado_stock === 'Stock bajo').length} ·{' '}
                Sin stock: {lista.filter(a => a.estado_stock === 'Sin stock').length}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}


// ══════════════════════════════════════════════════════════════════════════════
// Predicciones IA
// ══════════════════════════════════════════════════════════════════════════════

function SeccionPredicciones() {
  const [datos,    setDatos]    = useState([])
  const [cargando, setCargando] = useState(true)
  const [filtros,  setFiltros]  = useState({ autoparte: '', modelo: '' })
  const [panelAbierto, setPanelAbierto] = useState(false)

  const setF = (k, v) => setFiltros(f => ({ ...f, [k]: v }))
  const conteoFiltros = Object.values(filtros).filter(v => v !== '').length

  const cargar = useCallback(() => {
    setCargando(true)
    prediccionesApi.listar()
      .then(r => setDatos(r.data))
      .finally(() => setCargando(false))
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const modelosUnicos = [...new Set(datos.map(p => p.modelo_usado).filter(Boolean))]

  const lista = datos.filter(p => {
    if (filtros.autoparte && !p.autoparte_nombre?.toLowerCase().includes(filtros.autoparte.toLowerCase())) return false
    if (filtros.modelo    && p.modelo_usado !== filtros.modelo) return false
    return true
  })

  const paraExportar = lista.map(p => ({
    'Autoparte':        p.autoparte_nombre || p.autoparte_id,
    'Modelo IA':        p.modelo_usado || '',
    'Período':          p.periodo || '',
    'Demanda predicha': p.demanda_predicha,
    'Confianza (%)':    p.confianza != null ? `${p.confianza}%` : '',
    'Recomendación':    p.recomendacion || '',
    'Generada en':      p.creado_en ? format(new Date(p.creado_en), 'dd/MM/yyyy HH:mm') : '',
    'Generada por':     p.usuario_nombre || '',
  }))

  return (
    <div>
      <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="form-input" placeholder="Buscar por autoparte..."
          style={{ flex: 1, minWidth: '180px' }}
          value={filtros.autoparte} onChange={e => setF('autoparte', e.target.value)} />

        <PanelFiltros abierto={panelAbierto} onToggle={() => setPanelAbierto(v => !v)}
          count={conteoFiltros} onLimpiar={() => setFiltros({ autoparte: '', modelo: '' })}>
          <div className="grid-2" style={{ gap: '0.7rem' }}>
            <div className="form-group">
              <label className="form-label">Modelo IA utilizado</label>
              <select className="form-select" value={filtros.modelo} onChange={e => setF('modelo', e.target.value)}>
                <option value="">Todos los modelos</option>
                {modelosUnicos.map(m => <option key={m}>{m}</option>)}
              </select>
            </div>
          </div>
          {!cargando && (
            <p style={{ marginTop: '0.6rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {lista.length === datos.length
                ? `${datos.length} predicción${datos.length !== 1 ? 'es' : ''}`
                : `${lista.length} de ${datos.length} coinciden`}
            </p>
          )}
        </PanelFiltros>

        <BotonesExport datos={paraExportar} nombre="predicciones_ia" hoja="Predicciones" cargando={cargando} />

        <button className="btn btn-secondary btn-sm" onClick={cargar}
          style={{ display: 'flex', alignItems: 'center' }}>
          <RefreshCw size={12} />
        </button>
      </div>

      {cargando ? <Spinner /> : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Autoparte</th><th>Modelo IA</th><th>Período</th>
                  <th>Demanda predicha</th><th>Confianza</th>
                  <th>Recomendación</th><th>Generada en</th><th>Por</th>
                </tr>
              </thead>
              <tbody>
                {lista.length === 0
                  ? <tr><td colSpan={8}><EmptyState mensaje="Sin predicciones generadas." /></td></tr>
                  : lista.map(p => (
                    <tr key={p.id}>
                      <td style={{ fontWeight: 500 }}>{p.autoparte_nombre || p.autoparte_id}</td>
                      <td className="muted">{p.modelo_usado || '—'}</td>
                      <td className="muted">{p.periodo || '—'}</td>
                      <td style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.05rem' }}>
                        {p.demanda_predicha}
                      </td>
                      <td>
                        {p.confianza != null ? (
                          <span style={{
                            fontFamily: 'var(--font-display)',
                            color: p.confianza >= 75 ? 'var(--green)' : p.confianza >= 50 ? 'var(--orange)' : 'var(--red)',
                            fontWeight: 700,
                          }}>
                            {p.confianza}%
                          </span>
                        ) : '—'}
                      </td>
                      <td className="muted" style={{ maxWidth: '220px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {p.recomendacion || '—'}
                      </td>
                      <td className="muted">{p.creado_en ? format(new Date(p.creado_en), 'dd/MM/yyyy HH:mm') : '—'}</td>
                      <td className="muted">{p.usuario_nombre || '—'}</td>
                    </tr>
                  ))
                }
              </tbody>
            </table>
          </div>
          {lista.length > 0 && (
            <div style={{ padding: '0.5rem 1rem', borderTop: '1px solid var(--border)', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {lista.length} predicción{lista.length !== 1 ? 'es' : ''}
            </div>
          )}
        </div>
      )}
    </div>
  )
}


// ══════════════════════════════════════════════════════════════════════════════
// PÁGINA PRINCIPAL
// ══════════════════════════════════════════════════════════════════════════════

export default function Historial() {
  const [tabActiva, setTabActiva] = useState('movimientos')

  return (
    <div>
      <PageHeader titulo="Historial y Exportación" subtitulo="Registros históricos y descarga de datos" />

      {/* Tabs */}
      <div style={{
        display: 'flex', gap: '0.3rem',
        borderBottom: '1px solid var(--border)',
        marginBottom: '1.5rem',
      }}>
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTabActiva(id)}
            style={{
              display: 'flex', alignItems: 'center', gap: '0.45rem',
              padding: '0.55rem 1rem',
              background: 'none', border: 'none', cursor: 'pointer',
              fontSize: '0.88rem',
              fontWeight: tabActiva === id ? 700 : 400,
              color: tabActiva === id ? 'var(--orange)' : 'var(--text-muted)',
              borderBottom: tabActiva === id ? '2px solid var(--orange)' : '2px solid transparent',
              marginBottom: '-1px',
              transition: 'color 0.15s',
            }}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>

      {tabActiva === 'movimientos'  && <SeccionMovimientos />}
      {tabActiva === 'inventario'   && <SeccionInventario />}
      {tabActiva === 'predicciones' && <SeccionPredicciones />}
    </div>
  )
}