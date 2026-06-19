/**
 * pages/ImportarLote.jsx
 *
 * Importación masiva de autopartes por vehículo desguazado.
 *
 * Flujo:
 *  1. Admin ingresa datos del vehículo (marca, modelo, año, VIN)
 *  2. Agrega piezas con nombre, categoría, código, estado y stock
 *  3. Envía al backend POST /api/autopartes/lote
 *  4. Muestra resumen: creadas, omitidas por código duplicado, errores
 */
import { useState } from 'react'
import { autopartesApi } from '../api/client'
import { PageHeader, AlertBox } from '../components/ui/Badge'
import toast from 'react-hot-toast'
import { Plus, Trash2, Send, RotateCcw } from 'lucide-react'

const CATEGORIAS = [
  'Motor', 'Transmisión', 'Carrocería', 'Eléctrico',
  'Suspensión', 'Refrigeración', 'Dirección', 'Iluminación', 'Frenos', 'A/C', 'Otro',
]

const PIEZA_VACIA = {
  nombre: '', categoria: 'Motor', codigo: '', estado: 'Bueno',
  stock_actual: 1, stock_minimo: 1, ubicacion: '', compatibilidad: '',
}

const VEHICULO_VACIO = { marca: '', modelo: '', anio: '', vin: '' }

export default function ImportarLote() {
  const [vehiculo,  setVehiculo]  = useState(VEHICULO_VACIO)
  const [piezas,    setPiezas]    = useState([{ ...PIEZA_VACIA }])
  const [enviando,  setEnviando]  = useState(false)
  const [resultado, setResultado] = useState(null)

  const setVeh = (key, val) => setVehiculo(v => ({ ...v, [key]: val }))

  const setPieza = (idx, key, val) =>
    setPiezas(prev => prev.map((p, i) => i === idx ? { ...p, [key]: val } : p))

  const agregarPieza = () => {
    if (piezas.length >= 100) { toast.error('Máximo 100 piezas por lote.'); return }
    setPiezas(prev => [...prev, { ...PIEZA_VACIA }])
  }

  const eliminarPieza = (idx) =>
    setPiezas(prev => prev.filter((_, i) => i !== idx))

  const duplicarPieza = (idx) => {
    const copia = { ...piezas[idx], codigo: '' }
    setPiezas(prev => [...prev.slice(0, idx + 1), copia, ...prev.slice(idx + 1)])
  }

  const limpiar = () => {
    setVehiculo(VEHICULO_VACIO)
    setPiezas([{ ...PIEZA_VACIA }])
    setResultado(null)
  }

  const enviar = async () => {
    // Validaciones básicas frontend
    if (!vehiculo.marca || !vehiculo.modelo || !vehiculo.anio) {
      toast.error('Completa los datos del vehículo (marca, modelo y año son requeridos).')
      return
    }
    const codigosVacios = piezas.filter(p => !p.codigo.trim())
    if (codigosVacios.length > 0) {
      toast.error(`${codigosVacios.length} pieza(s) sin código. El código es requerido.`)
      return
    }

    setEnviando(true)
    try {
      const { data } = await autopartesApi.crearLote({
        ...vehiculo,
        piezas: piezas.map(p => ({
          ...p,
          codigo: p.codigo.trim().toUpperCase(),
          stock_actual: Number(p.stock_actual),
          stock_minimo: Number(p.stock_minimo),
        })),
      })
      setResultado(data)
      if (data.creadas > 0) {
        toast.success(`${data.creadas} piezas registradas correctamente.`)
      }
      if (data.omitidas > 0) {
        toast(`${data.omitidas} piezas omitidas por código duplicado.`, { icon: '⚠️' })
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Error al enviar el lote.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div>
      <PageHeader
        titulo="Importar Lote por Vehículo"
        subtitulo={`Registra hasta 100 piezas de un vehículo desguazado en un solo paso`}
      >
        {resultado && (
          <button className="btn btn-secondary" onClick={limpiar}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <RotateCcw size={14} /> Nuevo lote
          </button>
        )}
      </PageHeader>

      <AlertBox tipo="info" style={{ marginBottom: '1.2rem' }}>
        <strong>¿Cómo funciona?</strong> Ingresa los datos del vehículo una sola vez y luego
        lista todas las piezas que desmontaste. El código de cada pieza debe ser único en el sistema.
        Las piezas con código duplicado se omiten sin cancelar el resto del lote.
      </AlertBox>

      {/* ── Datos del vehículo ─────────────────────────────── */}
      <div className="card" style={{ marginBottom: '1.2rem' }}>
        <div className="card-header">1. Datos del vehículo fuente</div>
        <div className="grid-4" style={{ gap: '0.8rem' }}>
          <div className="form-group">
            <label className="form-label">Marca *</label>
            <input className="form-input" placeholder="Toyota, Renault..."
              value={vehiculo.marca} onChange={e => setVeh('marca', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Modelo *</label>
            <input className="form-input" placeholder="Corolla, Logan..."
              value={vehiculo.modelo} onChange={e => setVeh('modelo', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Año *</label>
            <input className="form-input" placeholder="2018" maxLength={4}
              value={vehiculo.anio} onChange={e => setVeh('anio', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">VIN <span style={{ color: 'var(--text-dim)' }}>(opcional)</span></label>
            <input className="form-input" placeholder="17 caracteres"
              value={vehiculo.vin} onChange={e => setVeh('vin', e.target.value)} />
          </div>
        </div>
      </div>

      {/* ── Lista de piezas ───────────────────────────────── */}
      <div className="card" style={{ marginBottom: '1.2rem' }}>
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>2. Piezas a registrar ({piezas.length}/100)</span>
          <button className="btn btn-secondary btn-sm" onClick={agregarPieza}
            style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <Plus size={13} /> Agregar pieza
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', marginTop: '0.5rem' }}>
          {piezas.map((pieza, idx) => (
            <div key={idx} style={{
              background: 'var(--bg-card2)', borderRadius: '8px',
              padding: '0.9rem', border: '1px solid var(--border)',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.7rem' }}>
                <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--orange)' }}>
                  Pieza #{idx + 1}
                </span>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button className="btn btn-secondary btn-sm" title="Duplicar pieza"
                    onClick={() => duplicarPieza(idx)} style={{ fontSize: '0.75rem' }}>
                    Duplicar
                  </button>
                  {piezas.length > 1 && (
                    <button className="btn btn-danger btn-sm" onClick={() => eliminarPieza(idx)}>
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.6rem' }}>
                <div className="form-group">
                  <label className="form-label">Nombre *</label>
                  <input className="form-input" placeholder="Alternador 12V"
                    value={pieza.nombre} onChange={e => setPieza(idx, 'nombre', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Código *</label>
                  <input className="form-input" placeholder="ALT-TOY-001"
                    value={pieza.codigo} onChange={e => setPieza(idx, 'codigo', e.target.value.toUpperCase())}
                    style={{ textTransform: 'uppercase', fontFamily: 'monospace' }} />
                </div>
                <div className="form-group">
                  <label className="form-label">Categoría</label>
                  <select className="form-select" value={pieza.categoria}
                    onChange={e => setPieza(idx, 'categoria', e.target.value)}>
                    {CATEGORIAS.map(c => <option key={c}>{c}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Estado</label>
                  <select className="form-select" value={pieza.estado}
                    onChange={e => setPieza(idx, 'estado', e.target.value)}>
                    <option>Bueno</option><option>Regular</option><option>Dañado</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Cant. inicial</label>
                  <input type="number" className="form-input" min={0}
                    value={pieza.stock_actual} onChange={e => setPieza(idx, 'stock_actual', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Stock mín.</label>
                  <input type="number" className="form-input" min={0}
                    value={pieza.stock_minimo} onChange={e => setPieza(idx, 'stock_minimo', e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Ubicación</label>
                  <input className="form-input" placeholder="Estante A-1"
                    value={pieza.ubicacion} onChange={e => setPieza(idx, 'ubicacion', e.target.value)} />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '0.8rem', marginTop: '1.2rem' }}>
          <button className="btn btn-secondary" onClick={agregarPieza}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Plus size={14} /> Agregar otra pieza
          </button>
          <button className="btn btn-primary" onClick={enviar} disabled={enviando}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Send size={14} />
            {enviando ? 'Enviando...' : `Registrar ${piezas.length} pieza${piezas.length !== 1 ? 's' : ''}`}
          </button>
        </div>
      </div>

      {/* ── Resultado del lote ────────────────────────────── */}
      {resultado && (
        <div className="card">
          <div className="card-header">Resultado de la importación</div>

          <div style={{ display: 'flex', gap: '2rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Creadas</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', fontWeight: 800, color: 'var(--green)' }}>
                {resultado.creadas}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Omitidas</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', fontWeight: 800, color: 'var(--amber)' }}>
                {resultado.omitidas}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Errores</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', fontWeight: 800, color: 'var(--red)' }}>
                {resultado.errores.length}
              </div>
            </div>
          </div>

          {resultado.errores.length > 0 && (
            <div style={{ background: 'rgba(239,68,68,0.06)', borderRadius: '6px', padding: '0.8rem', marginBottom: '1rem' }}>
              <div style={{ fontWeight: 600, marginBottom: '0.4rem', color: 'var(--red)', fontSize: '0.88rem' }}>Detalle de omisiones y errores</div>
              {resultado.errores.map((e, i) => (
                <div key={i} style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>
                  • {e}
                </div>
              ))}
            </div>
          )}

          {resultado.autopartes.length > 0 && (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr><th>Código</th><th>Nombre</th><th>Categoría</th><th>Estado</th><th>Stock</th></tr>
                </thead>
                <tbody>
                  {resultado.autopartes.map(ap => (
                    <tr key={ap.id}>
                      <td style={{ fontFamily: 'monospace', fontSize: '0.85rem' }}>{ap.codigo}</td>
                      <td style={{ fontWeight: 500 }}>{ap.nombre}</td>
                      <td className="muted">{ap.categoria}</td>
                      <td className="muted">{ap.estado}</td>
                      <td style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>{ap.stock_actual}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
