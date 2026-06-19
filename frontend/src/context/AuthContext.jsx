/**
 * context/AuthContext.jsx
 *
 * Estado global de autenticación con refresh token.
 */

import { createContext, useContext, useReducer, useEffect } from 'react'
import { authApi } from '../api/client'
import client from '../api/client'

// ── Estado inicial ──────────────────────────────────────────

const initialState = {
  usuario:  null,
  token:    localStorage.getItem('token') || null,
  cargando: true,
}

// ── Reducer ─────────────────────────────────────────────────

function authReducer(state, action) {
  switch (action.type) {
    case 'LOGIN':
      return { ...state, usuario: action.payload.usuario, token: action.payload.token, cargando: false }
    case 'LOGOUT':
      return { usuario: null, token: null, cargando: false }
    case 'SET_USUARIO':
      return { ...state, usuario: action.payload, cargando: false }
    case 'SET_CARGANDO':
      return { ...state, cargando: action.payload }
    default:
      return state
  }
}

// ── Context ─────────────────────────────────────────────────

const AuthContext = createContext(null)

// ── Provider ─────────────────────────────────────────────────

export function AuthProvider({ children }) {
  const [state, dispatch] = useReducer(authReducer, initialState)

  // Al montar: verificar el access_token con /me
  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) {
      dispatch({ type: 'SET_CARGANDO', payload: false })
      return
    }
    authApi.me()
      .then(({ data }) => dispatch({ type: 'SET_USUARIO', payload: data }))
      .catch(() => {
        // El interceptor ya intentó renovar el token; si llega aquí, sesión expirada
        localStorage.removeItem('token')
        localStorage.removeItem('refreshToken')
        localStorage.removeItem('usuario')
        dispatch({ type: 'LOGOUT' })
      })
  }, [])

  // ── Interceptor de renovación automática ───────────────

  useEffect(() => {
    let isRefreshing = false
    let failedQueue  = []

    const processQueue = (error, token = null) => {
      failedQueue.forEach(({ resolve, reject }) =>
        error ? reject(error) : resolve(token)
      )
      failedQueue = []
    }

    const interceptorId = client.interceptors.response.use(
      (response) => response,
      async (error) => {
        const original = error.config

        if (
          error.response?.status === 401 &&
          !original._retry &&
          window.location.pathname !== '/login'
        ) {
          const refreshToken = localStorage.getItem('refreshToken')
          if (!refreshToken) {
            // Sin refresh token → desloguear
            dispatch({ type: 'LOGOUT' })
            localStorage.removeItem('token')
            localStorage.removeItem('refreshToken')
            localStorage.removeItem('usuario')
            window.location.href = '/login'
            return Promise.reject(error)
          }

          if (isRefreshing) {
            // Cola: esperar a que termine la renovación en curso
            return new Promise((resolve, reject) => {
              failedQueue.push({ resolve, reject })
            }).then((token) => {
              original.headers.Authorization = `Bearer ${token}`
              return client(original)
            })
          }

          original._retry  = true
          isRefreshing     = true

          try {
            const { data } = await authApi.refresh(refreshToken)
            localStorage.setItem('token', data.access_token)
            localStorage.setItem('refreshToken', data.refresh_token)
            client.defaults.headers.common.Authorization = `Bearer ${data.access_token}`
            processQueue(null, data.access_token)
            original.headers.Authorization = `Bearer ${data.access_token}`
            return client(original)
          } catch (refreshError) {
            processQueue(refreshError, null)
            dispatch({ type: 'LOGOUT' })
            localStorage.removeItem('token')
            localStorage.removeItem('refreshToken')
            localStorage.removeItem('usuario')
            window.location.href = '/login'
            return Promise.reject(refreshError)
          } finally {
            isRefreshing = false
          }
        }

        return Promise.reject(error)
      }
    )

    return () => client.interceptors.response.eject(interceptorId)
  }, [])

  // ── Acciones ─────────────────────────────────────────────

  const login = async (correo, contrasena) => {
    const { data } = await authApi.login(correo, contrasena)
    localStorage.setItem('token', data.access_token)
    localStorage.setItem('refreshToken', data.refresh_token)
    const { data: usuario } = await authApi.me()
    localStorage.setItem('usuario', JSON.stringify(usuario))
    dispatch({ type: 'LOGIN', payload: { token: data.access_token, usuario } })
    return usuario
  }

  const logout = async () => {
    try {
      const refreshToken = localStorage.getItem('refreshToken')
      if (refreshToken) {
        await authApi.logout(refreshToken)   // revoca en el servidor
      }
    } catch {
      // Ignorar errores de red al cerrar sesión
    } finally {
      localStorage.removeItem('token')
      localStorage.removeItem('refreshToken')
      localStorage.removeItem('usuario')
      dispatch({ type: 'LOGOUT' })
    }
  }

  const esAdmin = state.usuario?.rol === 'Administrador'

  return (
    <AuthContext.Provider value={{ ...state, login, logout, esAdmin }}>
      {children}
    </AuthContext.Provider>
  )
}

// ── Hook de acceso ────────────────────────────────────────────

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}
