/**
 * pages/Login.jsx
 * 
 * Pantalla de inicio de sesión con tema industrial automotriz.
 */

import { useState } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Wrench, Lock, Mail } from 'lucide-react'

export default function Login() {
  const { login, token } = useAuth()
  const navigate = useNavigate()

  const [correo,    setCorreo]    = useState('')
  const [contrasena, setContrasena] = useState('')
  const [error,     setError]     = useState('')
  const [loading,   setLoading]   = useState(false)

  if (token) return <Navigate to="/dashboard" replace />

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(correo, contrasena)
      navigate('/dashboard')
    } catch (err) {
      setError(err.response?.data?.detail || 'Correo o contraseña incorrectos.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--bg-primary)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '1rem',
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Fondo decorativo industrial */}
      <div style={{
        position: 'absolute', inset: 0, opacity: 0.03,
        backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 40px, var(--orange) 40px, var(--orange) 41px), repeating-linear-gradient(90deg, transparent, transparent 40px, var(--orange) 40px, var(--orange) 41px)',
      }} />
      <div style={{ position: 'absolute', top: '15%', right: '10%', width: '300px', height: '300px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(249,115,22,0.07) 0%, transparent 70%)' }} />

      <div style={{ width: '100%', maxWidth: '400px', position: 'relative' }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: '56px', height: '56px',
            background: 'rgba(249,115,22,0.12)',
            border: '2px solid var(--orange)',
            borderRadius: '50%',
            marginBottom: '1rem',
          }}>
            <Wrench size={26} color="var(--orange)" />
          </div>
          <h1 style={{ fontSize: '2.2rem', marginBottom: '0.2rem' }}>Autos El Prado</h1>
          <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.2em' }}>
            Sistema de Inventario
          </p>
        </div>

        {/* Card de login */}
        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          borderTop: '3px solid var(--orange)',
          borderRadius: 'var(--radius-lg)',
          padding: '2rem',
        }}>
          <div className="card-header" style={{ marginBottom: '1.4rem' }}>Iniciar Sesión</div>

          {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="form-group">
              <label className="form-label">
                <Mail size={12} style={{ display: 'inline', marginRight: '0.3rem' }} />
                Correo electrónico
              </label>
              <input
                type="email"
                className="form-input"
                placeholder="usuario@prado.com"
                value={correo}
                onChange={e => setCorreo(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                <Lock size={12} style={{ display: 'inline', marginRight: '0.3rem' }} />
                Contraseña
              </label>
              <input
                type="password"
                className="form-input"
                placeholder="••••••••"
                value={contrasena}
                onChange={e => setContrasena(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-full"
              style={{ marginTop: '0.5rem', padding: '0.7rem' }}
              disabled={loading}
            >
              {loading ? 'Verificando...' : 'Ingresar al Sistema'}
            </button>
          </form>
        </div>

        <p style={{ textAlign: 'center', color: 'var(--text-dim)', fontSize: '0.72rem', marginTop: '1.5rem', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
          Autos El Prado S.A.S. © {new Date().getFullYear()}
        </p>
      </div>
    </div>
  )
}
