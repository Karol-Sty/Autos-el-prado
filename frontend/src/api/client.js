/**
 * api/client.js
 */

import axios from 'axios'

const client = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
})

// ── Request: inyectar JWT ────────────────────────────────────
client.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Nota: el interceptor de renovación de tokens 401 está en AuthContext.jsx
// para evitar dependencias circulares con authApi.refresh().

// ── Response: manejar 403, 429 ───────────────────────────────
client.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    const estaEnLogin = window.location.pathname === '/login'

    if (status === 403) {
      const detail = error.response?.data?.detail || ''
      if (detail.toLowerCase().includes('desactivada') && !estaEnLogin) {
        localStorage.removeItem('token')
        localStorage.removeItem('refreshToken')
        localStorage.removeItem('usuario')
        window.location.href = '/login?razon=desactivada'
      }
    }

    if (status === 429) {
      console.warn('[Rate limit]', error.response?.data?.detail)
    }

    return Promise.reject(error)
  }
)

// ── Auth ─────────────────────────────────────────────────────
export const authApi = {
  login: (correo, contrasena) =>
    client.post(
      '/auth/login',
      new URLSearchParams({ username: correo, password: contrasena }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    ),

  /** Renueva el access_token usando el refresh_token. */
  refresh: (refreshToken) =>
    client.post('/auth/refresh', { refresh_token: refreshToken }),

  /** Cierra sesión revocando el refresh_token en el servidor. */
  logout: (refreshToken) =>
    client.post('/auth/logout', { refresh_token: refreshToken }),

  me: () => client.get('/auth/me'),
}

// ── Autopartes ───────────────────────────────────────────────
export const autopartesApi = {
  listar:    (params)    => client.get('/autopartes', { params }),
  obtener:   (id)        => client.get(`/autopartes/${id}`),
  crear:     (datos)     => client.post('/autopartes', datos),
  /** Importación masiva: hasta 100 piezas de un vehículo desguazado. */
  crearLote: (datos)     => client.post('/autopartes/lote', datos),
  editar:    (id, datos) => client.patch(`/autopartes/${id}`, datos),
  eliminar:  (id)        => client.delete(`/autopartes/${id}`),
}

// ── Compatibilidad ──────────────────────────────────────
export const compatibilidadApi = {
  /** Lista compatibilidades registradas para una autoparte. */
  listar:  (autoparteId)              => client.get(`/autopartes/${autoparteId}/compatibilidad`),
  /** Agrega un registro de compatibilidad (marca/modelo/año). Solo admin. */
  agregar: (autoparteId, datos)       => client.post(`/autopartes/${autoparteId}/compatibilidad`, datos),
  /** Elimina un registro de compatibilidad. Solo admin. */
  eliminar:(autoparteId, compId)      => client.delete(`/autopartes/${autoparteId}/compatibilidad/${compId}`),
  /**
   * Busca piezas compatibles con un vehículo.
   * params: { marca, modelo, anio }
   */
  buscar:  (params)                   => client.get('/compatibilidad/buscar', { params }),
}

// ── Movimientos ──────────────────────────────────────────────
export const movimientosApi = {
  listar:    (params) => client.get('/movimientos', { params }),
  registrar: (datos)  => client.post('/movimientos', datos),
}

// ── Alertas ──────────────────────────────────────────────────
export const alertasApi = {
  listar:         ()   => client.get('/alertas'),
  pendientes:     ()   => client.get('/alertas/pendientes'),
  marcarCumplida: (id) => client.patch(`/alertas/${id}/cumplida`),
  recalcular:     ()   => client.post('/alertas/recalcular'),
}

// ── Predicciones (asíncrono con polling) ─────────────────────
export const prediccionesApi = {
  /**
   * Lanza el entrenamiento LSTM en segundo plano.
   * Retorna { job_id, estado: "procesando" } inmediatamente (HTTP 202).
   */
  generar:     (datos) => client.post('/predicciones', datos),

  /**
   * Polling: consulta el estado de un job LSTM.
   * Llamar cada 2 s hasta que estado === "completado" o "error".
   */
  estadoJob:   (jobId) => client.get(`/predicciones/job/${jobId}`),

  listar:      ()   => client.get('/predicciones'),
  porAutoparte:(id) => client.get(`/predicciones/autoparte/${id}`),
}

// ── Usuarios ─────────────────────────────────────────────────
export const usuariosApi = {
  listar:     ()           => client.get('/usuarios'),
  crear:      (datos)      => client.post('/usuarios', datos),
  editar:     (id, datos)  => client.patch(`/usuarios/${id}`, datos),
  desactivar: (id)         => client.patch(`/usuarios/${id}/desactivar`),
  reactivar:  (id)         => client.patch(`/usuarios/${id}/reactivar`),
  eliminar:   (id)         => client.delete(`/usuarios/${id}`),
}

// ── Dashboard (todos los cálculos en el backend) ─────────────
export const dashboardApi = {
  metricas:              ()        => client.get('/dashboard/metricas'),

  /** dias: 1-30. Retorna [{dia, Entrada, Salida}] */
  movimientosPorDia:     (dias = 7) =>
    client.get('/dashboard/movimientos-por-dia', { params: { dias } }),

  /** Retorna [{categoria, total_stock, total_piezas}] */
  stockPorCategoria:     ()        => client.get('/dashboard/stock-por-categoria'),

  /** Top N autopartes más movidas. params: tipo, dias, limit */
  topMovimientos:        (params)  => client.get('/dashboard/top-movimientos', { params }),

  /** Categorías con stock crítico [{categoria, sin_stock, stock_bajo}] */
  alertasPorCategoria:   ()        => client.get('/dashboard/alertas-por-categoria'),

  /** Log de auditoría con filtros server-side. Solo admin. */
  auditoria:             (params)  => client.get('/dashboard/auditoria', { params }),

  /** Lista de tipos de acción únicos para poblar el filtro dropdown. */
  accionesAuditoria:     ()        => client.get('/dashboard/acciones-auditoria'),

  /** Política de retención: elimina registros de auditoría más viejos que N días. */
  archivarAuditoria:     (dias)    => client.delete('/dashboard/auditoria/archivar', { params: { dias } }),
}

// ── Perfil ───────────────────────────────────────────────────
export const perfilApi = {
  obtener:           ()      => client.get('/perfil'),
  actualizar:        (datos) => client.patch('/perfil', datos),
  cambiarContrasena: (datos) => client.post('/perfil/cambiar-contrasena', datos),
  actividad:         ()      => client.get('/perfil/actividad'),
}

export default client
