/**
 * pages/Perfil.jsx 
 * 
 * Mi Perfil (admin y empleado).
 *
 * Endpoints usados:
 *   GET   /api/perfil
 *   PATCH /api/perfil
 *   POST  /api/perfil/cambiar-contrasena
 *   GET   /api/perfil/actividad
 */
import { useState, useEffect } from 'react'
import { perfilApi } from '../api/client'
import { Badge, Spinner, PageHeader } from '../components/ui/Badge'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import { User, Lock, Activity } from 'lucide-react'

export default function Perfil() {
  const [perfil,    setPerfil]    = useState(null)
  const [actividad, setActividad] = useState([])
  const [cargando,  setCargando]  = useState(true)

  // ── Formulario nombre ──────────────────────────────────────
  const [editNombre, setEditNombre] = useState('')
  const [guardando,  setGuardando]  = useState(false)

  // ── Formulario contraseña ──────────────────────────────────
  const [pass, setPass] = useState({ actual: '', nueva: '', confirmar: '' })
  const [cambiandoPass, setCambiandoPass] = useState(false)

  // ── Carga inicial ──────────────────────────────────────────
  useEffect(() => {
    Promise.all([perfilApi.obtener(), perfilApi.actividad()])
      .then(([{ data: p }, { data: a }]) => {
        setPerfil(p)
        setEditNombre(p.nombre)
        setActividad(a)
      })
      .catch(() => toast.error('Error al cargar el perfil.'))
      .finally(() => setCargando(false))
  }, [])

  // ── Guardar nombre ─────────────────────────────────────────
  const guardarNombre = async (e) => {
    e.preventDefault()
    setGuardando(true)
    try {
      const { data } = await perfilApi.actualizar({ nombre: editNombre })
      setPerfil(data)
      toast.success('Nombre actualizado.')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Error al guardar.')
    } finally {
      setGuardando(false)
    }
  }

  // ── Cambiar contraseña ─────────────────────────────────────
  const cambiarContrasena = async (e) => {
    e.preventDefault()
    if (pass.nueva !== pass.confirmar) {
      toast.error('Las contraseñas nuevas no coinciden.')
      return
    }
    setCambiandoPass(true)
    try {
      await perfilApi.cambiarContrasena({
        contrasena_actual: pass.actual,
        contrasena_nueva:  pass.nueva,
      })
      toast.success('Contraseña actualizada.')
      setPass({ actual: '', nueva: '', confirmar: '' })
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Error al cambiar contraseña.')
    } finally {
      setCambiandoPass(false)
    }
  }

  if (cargando) return <Spinner />

  return (
    <div>
      <PageHeader titulo="Mi Perfil" subtitulo="Información de tu cuenta" />

      <div className="grid-2" style={{ marginBottom: '1.5rem', alignItems: 'start' }}>

        {/* ── Tarjeta de identidad ──────────────────────── */}
        <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
          <div style={{
            width: '72px', height: '72px', borderRadius: '50%',
            background: 'rgba(249,115,22,0.12)', border: '2px solid var(--orange)',
            margin: '0 auto 1rem', display: 'flex',
            alignItems: 'center', justifyContent: 'center',
          }}>
            <User size={32} color="var(--orange)" />
          </div>

          <div style={{
            fontFamily: 'var(--font-display)', fontSize: '1.4rem',
            fontWeight: 800, letterSpacing: '0.06em', marginBottom: '0.4rem',
          }}>
            {perfil?.nombre}
          </div>

          <Badge tipo={perfil?.rol} />

          <div style={{ marginTop: '0.8rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {perfil?.correo}
          </div>
          <div style={{ marginTop: '0.4rem', fontSize: '0.78rem', color: 'var(--text-dim)' }}>
            Miembro desde{' '}
            {perfil?.creado_en
              ? format(new Date(perfil.creado_en), 'dd/MM/yyyy')
              : '—'}
          </div>
        </div>

        {/* ── Formularios ───────────────────────────────── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

          {/* Editar nombre */}
          <div className="card">
            <div className="card-header">
              <User size={14} style={{ display: 'inline', marginRight: '0.4rem' }} />
              Editar nombre
            </div>
            <form onSubmit={guardarNombre} style={{ display: 'flex', gap: '0.8rem' }}>
              <input
                className="form-input"
                style={{ flex: 1 }}
                value={editNombre}
                onChange={e => setEditNombre(e.target.value)}
                placeholder="Tu nombre completo"
                required
                minLength={2}
              />
              <button className="btn btn-primary" type="submit" disabled={guardando}>
                {guardando ? 'Guardando...' : 'Guardar'}
              </button>
            </form>
            <div style={{ marginTop: '0.6rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              El correo electrónico y el rol no pueden modificarse desde aquí.
            </div>
          </div>

          {/* Cambiar contraseña */}
          <div className="card">
            <div className="card-header">
              <Lock size={14} style={{ display: 'inline', marginRight: '0.4rem' }} />
              Cambiar contraseña
            </div>
            <form
              onSubmit={cambiarContrasena}
              style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}
            >
              <div className="form-group">
                <label className="form-label">Contraseña actual</label>
                <input
                  type="password" className="form-input"
                  value={pass.actual} required
                  onChange={e => setPass(p => ({ ...p, actual: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Nueva contraseña</label>
                <input
                  type="password" className="form-input"
                  value={pass.nueva} required minLength={6}
                  onChange={e => setPass(p => ({ ...p, nueva: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Confirmar nueva contraseña</label>
                <input
                  type="password" className="form-input"
                  value={pass.confirmar} required minLength={6}
                  onChange={e => setPass(p => ({ ...p, confirmar: e.target.value }))}
                />
              </div>
              <button className="btn btn-primary" type="submit" disabled={cambiandoPass}>
                {cambiandoPass ? 'Actualizando...' : 'Actualizar contraseña'}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* ── Actividad reciente ─────────────────────────────── */}
      <div className="card" style={{ padding: 0 }}>
        <div style={{ padding: '1rem 1.2rem' }}>
          <div className="card-header" style={{ margin: 0, border: 'none', padding: 0 }}>
            <Activity size={14} style={{ display: 'inline', marginRight: '0.4rem' }} />
            Mi actividad reciente
          </div>
        </div>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Acción</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody>
              {actividad.length === 0 ? (
                <tr>
                  <td colSpan={3} style={{
                    padding: '2rem', textAlign: 'center',
                    color: 'var(--text-dim)', fontSize: '0.85rem',
                  }}>
                    Sin actividad registrada aún.
                  </td>
                </tr>
              ) : (
                actividad.map(a => (
                  <tr key={a.id}>
                    <td className="muted" style={{ whiteSpace: 'nowrap', fontSize: '0.82rem' }}>
                      {a.fecha ? format(new Date(a.fecha), 'dd/MM/yyyy HH:mm') : '—'}
                    </td>
                    <td style={{
                      fontFamily: 'var(--font-display)', color: 'var(--orange)',
                      fontSize: '0.88rem', letterSpacing: '0.03em',
                    }}>
                      {a.accion}
                    </td>
                    <td className="muted" style={{
                      fontSize: '0.82rem', maxWidth: '300px',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {a.detalle || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}