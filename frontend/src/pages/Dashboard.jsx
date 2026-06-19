/**
 * pages/Dashboard.jsx
 */

import { useEffect, useState } from 'react'
import { dashboardApi, alertasApi } from '../api/client'
import { MetricCard } from '../components/ui/MetricCard'
import { Spinner, AlertBox, EmptyState, PageHeader } from '../components/ui/Badge'
import {
  Package, AlertTriangle, TrendingDown, BarChart3,
  ArrowLeftRight, CheckCircle2,
} from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, CartesianGrid, Line,
} from 'recharts'
import { format } from 'date-fns'
import { useAuth } from '../context/AuthContext'

const COLORES_STOCK = ['#22c55e', '#f97316', '#ef4444']
const COLOR_ENTRADA = '#22c55e'
const COLOR_SALIDA  = '#f97316'
const COLOR_ACUM    = '#60a5fa'

const TooltipEstilo = {
  contentStyle: {
    background: 'var(--bg-card2)', border: '1px solid var(--border)',
    borderRadius: '4px', fontSize: '0.82rem',
  },
  labelStyle: { color: 'var(--text-primary)', fontWeight: 700 },
  cursor: { fill: 'rgba(249,115,22,0.06)' },
}

export default function Dashboard() {
  const { esAdmin } = useAuth()

  const [metricas,       setMetricas]       = useState(null)
  const [mov7,           setMov7]           = useState([])
  const [mov30,          setMov30]          = useState([])
  const [stockCat,       setStockCat]       = useState([])
  const [topMovimientos, setTopMovimientos] = useState([])
  const [alertasCat,     setAlertasCat]     = useState([])
  const [alertas,        setAlertas]        = useState([])
  const [cargando,       setCargando]       = useState(true)

  useEffect(() => {
    Promise.all([
      dashboardApi.metricas(),
      dashboardApi.movimientosPorDia(7),
      dashboardApi.movimientosPorDia(30),
      dashboardApi.stockPorCategoria(),
      dashboardApi.topMovimientos({ tipo: 'Salida', dias: 30, limit: 8 }),
      dashboardApi.alertasPorCategoria(),
      alertasApi.pendientes(),
    ]).then(([m, m7, m30, sc, top, ac, al]) => {
      setMetricas(m.data)
      // Backend entrega: [{dia, Entrada, Salida}]
      setMov7(m7.data.map(r => ({ label: r.dia?.slice(5), entradas: r.Entrada, salidas: r.Salida })))
      // Calcular balance acumulado en el cliente (solo suma, no agrega datos)
      let acum = 0
      setMov30(m30.data.map(r => {
        acum += (r.Entrada || 0) - (r.Salida || 0)
        return { label: r.dia?.slice(5), entradas: r.Entrada || 0, salidas: r.Salida || 0, balance: acum }
      }))
      setStockCat(sc.data)
      setTopMovimientos(top.data.map(r => ({
        nombre: r.nombre.length > 18 ? r.nombre.slice(0, 17) + '…' : r.nombre,
        total: r.total_movido,
      })))
      setAlertasCat(ac.data)
      setAlertas(al.data)
    }).finally(() => setCargando(false))
  }, [])

  // Pie de estado de inventario desde métricas del backend
  const datosPie = metricas ? [
    { name: 'Normal',     value: metricas.total_autopartes - metricas.stock_bajo - metricas.sin_stock },
    { name: 'Stock bajo', value: metricas.stock_bajo },
    { name: 'Sin stock',  value: metricas.sin_stock },
  ] : []

  if (cargando) return <Spinner />

  return (
    <div>
      <PageHeader titulo="Dashboard" subtitulo="Resumen general del inventario" />

      {/* ── Métricas ──────────────────────────────────────── */}
      <div className="grid-4" style={{ marginBottom: '1.5rem' }}>
        <MetricCard label="Total Autopartes"   value={metricas?.total_autopartes}   icon={Package}       acento="orange" />
        <MetricCard label="Sin Stock"          value={metricas?.sin_stock}          icon={AlertTriangle} acento="red"    />
        <MetricCard label="Stock Bajo"         value={metricas?.stock_bajo}         icon={TrendingDown}  acento="amber"  />
        <MetricCard label="Alertas Pendientes" value={metricas?.alertas_pendientes} icon={CheckCircle2}  acento="blue"   />
      </div>
      <div className="grid-2" style={{ marginBottom: '1.5rem' }}>
        <MetricCard label="Unidades en Inventario" value={metricas?.unidades_totales} icon={BarChart3}      acento="green"  />
        <MetricCard label="Movimientos Hoy"        value={metricas?.movimientos_hoy}  icon={ArrowLeftRight} acento="orange" />
      </div>

      {/* ── Fila 1: últimos 7 días + pie ──────────────────── */}
      <div className="grid-2" style={{ marginBottom: '1.5rem' }}>
        <div className="card">
          <div className="card-header">Movimientos — Últimos 7 días</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={mov7} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip {...TooltipEstilo} />
              <Bar dataKey="entradas" name="Entradas" fill={COLOR_ENTRADA} radius={[3,3,0,0]} />
              <Bar dataKey="salidas"  name="Salidas"  fill={COLOR_SALIDA}  radius={[3,3,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <div className="card-header">Estado del Inventario</div>
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie data={datosPie} cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={3} dataKey="value">
                {datosPie.map((_, i) => <Cell key={i} fill={COLORES_STOCK[i]} />)}
              </Pie>
              <Tooltip contentStyle={TooltipEstilo.contentStyle} />
              <Legend formatter={v => <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{v}</span>} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── Fila 2: 30 días + balance acumulado ───────────── */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">Movimientos por tipo — Últimos 30 días</div>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={mov30} margin={{ top: 4, right: 16, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} interval={4} />
            <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip {...TooltipEstilo} />
            <Legend formatter={v => <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{v}</span>} />
            <Bar dataKey="entradas" name="Entradas" fill={COLOR_ENTRADA} radius={[2,2,0,0]} />
            <Bar dataKey="salidas"  name="Salidas"  fill={COLOR_SALIDA}  radius={[2,2,0,0]} />
            <Line type="monotone" dataKey="balance" name="Balance acum." stroke={COLOR_ACUM} strokeWidth={2} dot={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* ── Fila 3: top piezas + stock por categoría ──────── */}
      <div className="grid-2" style={{ marginBottom: '1.5rem' }}>
        <div className="card">
          <div className="card-header">Productos más utilizados (30 días)</div>
          {topMovimientos.length === 0
            ? <EmptyState mensaje="Sin movimientos de salida." />
            : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={topMovimientos} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 0 }}>
                  <XAxis type="number" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="nombre" width={110} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip {...TooltipEstilo} />
                  <Bar dataKey="total" name="Unidades salidas" fill={COLOR_SALIDA} radius={[0,3,3,0]}>
                    {topMovimientos.map((_, i) => (
                      <Cell key={i} fill={`hsl(${24 + i * 8}, ${85 - i * 4}%, ${55 + i * 2}%)`} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )
          }
        </div>

        <div className="card">
          <div className="card-header">Stock por categoría</div>
          {stockCat.length === 0
            ? <EmptyState mensaje="Sin autopartes registradas." />
            : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={stockCat} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 0 }}>
                  <XAxis type="number" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="categoria" width={90} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip {...TooltipEstilo} />
                  <Bar dataKey="total_stock" name="Unidades" fill={COLOR_ENTRADA} radius={[0,3,3,0]}>
                    {stockCat.map((_, i) => <Cell key={i} fill={`hsl(${142 + i * 10}, 70%, ${45 + i * 2}%)`} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )
          }
        </div>
      </div>

      {/* ── Alertas por categoría ─────────────────────────── */}
      {alertasCat.length > 0 && (
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <div className="card-header">Categorías con stock crítico</div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={alertasCat} margin={{ top: 4, right: 16, left: -20, bottom: 0 }}>
              <XAxis dataKey="categoria" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip {...TooltipEstilo} />
              <Legend formatter={v => <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{v}</span>} />
              <Bar dataKey="stock_bajo" name="Stock bajo" fill={COLOR_SALIDA} radius={[2,2,0,0]} stackId="a" />
              <Bar dataKey="sin_stock"  name="Sin stock"  fill="#ef4444"      radius={[2,2,0,0]} stackId="a" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* ── Alertas pendientes recientes ──────────────────── */}
      <div className="card">
        <div className="card-header">Alertas Pendientes Recientes</div>
        {alertas.length === 0
          ? <AlertBox tipo="success">✅ No hay alertas pendientes en este momento.</AlertBox>
          : alertas.slice(0, 5).map(a => (
            <div key={a.id} className="alert alert-error" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>⚠️ <strong>{a.autoparte_nombre}</strong> — {a.tipo_alerta}</span>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {a.fecha_alerta ? format(new Date(a.fecha_alerta), 'dd/MM/yyyy HH:mm') : ''}
              </span>
            </div>
          ))
        }
      </div>
    </div>
  )
}
