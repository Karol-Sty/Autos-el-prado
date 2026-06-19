/**
 * pages/Prediccion.jsx
 *
 * Módulo de predicción de demanda.
 */
import { useEffect, useState, useRef } from 'react'
import { prediccionesApi, autopartesApi } from '../api/client'
import { Spinner, EmptyState, PageHeader, AlertBox } from '../components/ui/Badge'
import toast from 'react-hot-toast'
import {
  LineChart, Line, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, ReferenceLine,
} from 'recharts'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'

const PERIODOS = ['30 días', '60 días', '90 días']
const POLL_INTERVAL_MS = 2000

function formatearEtiquetaX(valor) {
  if (!valor) return ''
  if (typeof valor === 'string' && valor.startsWith('S')) return valor
  try { return format(parseISO(valor), 'dd/MM', { locale: es }) }
  catch { return valor }
}

const ESTADOS_ESPERA = [
  'Cargando datos históricos…',
  'Inicializando red neuronal…',
  'Entrenando LSTM (esto puede tardar ~20 s)…',
  'Ajustando pesos…',
  'Generando proyección…',
  'Casi listo…',
]

export default function Prediccion() {
  const [autopartes,   setAutopartes]   = useState([])
  const [predicciones, setPredicciones] = useState([])
  const [form,         setForm]         = useState({ autoparte_id: '', periodo: '30 días' })
  const [resultado,    setResultado]    = useState(null)
  const [cargando,     setCargando]     = useState(false)
  const [cargandoHist, setCargandoHist] = useState(true)
  const [estadoMsg,    setEstadoMsg]    = useState('')
  const [jobId,        setJobId]        = useState(null)
  const pollRef   = useRef(null)
  const msgIndexRef = useRef(0)

  useEffect(() => {
    Promise.all([
      autopartesApi.listar({ limit: 500 }),
      prediccionesApi.listar(),
    ])
      .then(([ap, pred]) => {
        setAutopartes(ap.data ?? [])
        setPredicciones(pred.data ?? [])
        if (ap.data?.length) setForm(f => ({ ...f, autoparte_id: ap.data[0].id }))
      })
      .catch(() => toast.error('No se pudieron cargar los datos iniciales.'))
      .finally(() => setCargandoHist(false))
  }, [])

  // Limpieza del polling al desmontar
  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current) }, [])

  const iniciarPolling = (jid) => {
    setJobId(jid)
    msgIndexRef.current = 0

    pollRef.current = setInterval(async () => {
      // Rotar mensajes de progreso
      msgIndexRef.current = (msgIndexRef.current + 1) % ESTADOS_ESPERA.length
      setEstadoMsg(ESTADOS_ESPERA[msgIndexRef.current])

      try {
        const { data: job } = await prediccionesApi.estadoJob(jid)

        if (job.estado === 'completado') {
          clearInterval(pollRef.current)
          setCargando(false)
          setResultado(job.resultado)
          setJobId(null)
          toast.success('Predicción generada correctamente.')
          prediccionesApi.listar().then(r => setPredicciones(r.data ?? []))
        } else if (job.estado === 'error') {
          clearInterval(pollRef.current)
          setCargando(false)
          setJobId(null)
          toast.error(job.error || 'Error en el entrenamiento LSTM.')
        }
      } catch {
        clearInterval(pollRef.current)
        setCargando(false)
        setJobId(null)
        toast.error('Error al consultar el estado del job.')
      }
    }, POLL_INTERVAL_MS)
  }

  const ejecutar = async (e) => {
    e.preventDefault()
    if (!form.autoparte_id) { toast.error('Selecciona una autoparte.'); return }

    setCargando(true)
    setResultado(null)
    setEstadoMsg(ESTADOS_ESPERA[0])

    try {
      const { data } = await prediccionesApi.generar({
        autoparte_id: Number(form.autoparte_id),
        periodo:      form.periodo,
        modelo:       'LSTM',
      })
      // 202 Accepted → backend retorna job_id
      iniciarPolling(data.job_id)
    } catch (err) {
      const detalle = err.response?.data?.detail
      toast.error(Array.isArray(detalle) ? detalle.map(e => e.msg).join(' | ') : (detalle || 'Error al lanzar predicción.'))
      setCargando(false)
    }
  }

  const datosGrafico = resultado ? [
    ...resultado.historico.map(h => ({ label: h.semana, historico: h.cantidad })),
    ...resultado.detalle_semanal.map(d => ({ label: d.semana, proyeccion: d.cantidad })),
  ] : []
  const separador = resultado?.historico?.at(-1)?.semana ?? null

  return (
    <div>
      <PageHeader titulo="Predicción IA" subtitulo="Proyección de demanda con red neuronal LSTM" />

      <AlertBox tipo="info">
        <strong>Modelo:</strong> Red neuronal LSTM (PyTorch) — 2 capas · 64 unidades · 300 épocas.
        El entrenamiento ocurre en segundo plano. Requiere mínimo <strong>12 semanas</strong> de historial.
        Si el historial es reciente, considera usar el modelo <em>Lineal</em> desde el selector.
      </AlertBox>

      {/* Formulario */}
      <div className="card" style={{ marginTop: '1.2rem', marginBottom: '1.5rem' }}>
        <div className="card-header">Configurar Predicción</div>
        <form onSubmit={ejecutar}>
          <div className="grid-3" style={{ marginBottom: '1rem' }}>
            <div className="form-group">
              <label className="form-label">Autoparte</label>
              <select className="form-select" value={form.autoparte_id}
                onChange={e => setForm(f => ({ ...f, autoparte_id: e.target.value }))}
                disabled={cargandoHist || cargando}>
                {autopartes.map(ap => (
                  <option key={ap.id} value={ap.id}>{ap.nombre}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Período de proyección</label>
              <select className="form-select" value={form.periodo}
                onChange={e => setForm(f => ({ ...f, periodo: e.target.value }))}
                disabled={cargando}>
                {PERIODOS.map(p => <option key={p}>{p}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Modelo</label>
              <select className="form-select" disabled>
                <option>LSTM (PyTorch)</option>
              </select>
            </div>
          </div>
          <button className="btn btn-primary" type="submit"
            disabled={cargando || cargandoHist || autopartes.length === 0}>
            {cargando ? `⏳ ${estadoMsg}` : '🚀 Ejecutar Predicción'}
          </button>
          {cargando && jobId && (
            <p style={{ marginTop: '0.6rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Job ID: <code>{jobId}</code> · consultando cada 2 s…
            </p>
          )}
        </form>
      </div>

      {/* Resultado */}
      {resultado && (
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <div className="card-header">Resultado — {resultado.autoparte_nombre}</div>
          <div style={{ display: 'flex', gap: '2rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Demanda estimada</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '2.5rem', fontWeight: 800, color: 'var(--orange)' }}>
                {Math.round(resultado.valor_total)}{' '}
                <span style={{ fontSize: '1rem', color: 'var(--text-muted)' }}>unidades</span>
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Período</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 700 }}>{resultado.periodo}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Modelo</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 700 }}>{resultado.modelo}</div>
            </div>
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
            ⚠️ La proyección es una estimación estadística basada en el historial disponible.
            Úsala como referencia, no como valor exacto.
          </p>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={datosGrafico} margin={{ top: 4, right: 16, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="label" tickFormatter={formatearEtiquetaX}
                tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: 'var(--bg-card2)', border: '1px solid var(--border)', fontSize: '0.85rem' }}
                labelFormatter={formatearEtiquetaX} />
              {separador && (
                <ReferenceLine x={separador} stroke="var(--border-light)" strokeDasharray="4 4"
                  label={{ value: 'Hoy', fill: 'var(--text-muted)', fontSize: 11 }} />
              )}
              <Line type="monotone" dataKey="historico" stroke="var(--blue)" strokeWidth={2}
                dot={{ r: 3 }} name="Histórico" connectNulls={false} />
              <Line type="monotone" dataKey="proyeccion" stroke="var(--orange)" strokeWidth={2}
                strokeDasharray="5 3" dot={{ r: 3 }} name="Proyección LSTM" connectNulls={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Historial de predicciones */}
      <div className="card" style={{ padding: 0 }}>
        <div style={{ padding: '1rem 1.2rem' }}>
          <div className="card-header" style={{ margin: 0, border: 'none', padding: 0 }}>Predicciones Generadas</div>
        </div>
        {cargandoHist ? <Spinner /> : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th><th>Autoparte</th><th>Modelo</th><th>Período</th><th>Demanda est.</th>
                </tr>
              </thead>
              <tbody>
                {predicciones.length === 0
                  ? <tr><td colSpan={5}><EmptyState mensaje="Sin predicciones generadas aún." /></td></tr>
                  : predicciones.map(p => (
                    <tr key={p.id}>
                      <td className="muted">
                        {p.fecha_generada ? format(parseISO(p.fecha_generada), 'dd/MM/yyyy HH:mm', { locale: es }) : '—'}
                      </td>
                      <td style={{ fontWeight: 500 }}>{p.autoparte_nombre}</td>
                      <td className="muted">{p.modelo_usado}</td>
                      <td className="muted">{p.periodo}</td>
                      <td style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 700, color: 'var(--orange)' }}>
                        {Math.round(p.valor_prediccion)} uds
                      </td>
                    </tr>
                  ))
                }
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
