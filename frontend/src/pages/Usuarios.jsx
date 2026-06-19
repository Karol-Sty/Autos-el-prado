/**
 * pages/Usuarios.jsx
 *
 * Gestión de usuarios (solo admin).
 */

import { useEffect, useState } from 'react'
import { usuariosApi } from '../api/client'
import { Badge } from '../components/ui/Badge'
import { Spinner, EmptyState, PageHeader, Modal } from '../components/ui/Badge'
import { useAuth } from '../context/AuthContext'
import toast from 'react-hot-toast'
import { Plus, Trash2, Pencil, UserX, UserCheck } from 'lucide-react'

const FORM_VACIO = { nombre: '', correo: '', contrasena: '', rol: 'Empleado' }

export default function Usuarios() {
  const { usuario: yo } = useAuth()
  const [usuarios,  setUsuarios]  = useState([])
  const [cargando,  setCargando]  = useState(true)
  const [modal,     setModal]     = useState(null)
  const [sel,       setSel]       = useState(null)
  const [form,      setForm]      = useState(FORM_VACIO)
  const [guardando, setGuardando] = useState(false)

  const cargar = () => {
    setCargando(true)
    usuariosApi.listar().then(r => setUsuarios(r.data)).finally(() => setCargando(false))
  }
  useEffect(() => { cargar() }, [])

  const abrirCrear   = ()  => { setForm(FORM_VACIO); setModal('crear') }
  const abrirEditar  = (u) => { setSel(u); setForm({ nombre: u.nombre, rol: u.rol }); setModal('editar') }
  const abrirEliminar = (u) => { setSel(u); setModal('eliminar') }
  const cerrar       = ()  => { setModal(null); setSel(null) }

  const handleGuardar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    try {
      if (modal === 'crear') {
        await usuariosApi.crear(form)
        toast.success('Usuario creado.')
      } else {
        await usuariosApi.editar(sel.id, { nombre: form.nombre, rol: form.rol })
        toast.success('Usuario actualizado.')
      }
      cerrar(); cargar()
    } catch (err) { toast.error(err.response?.data?.detail || 'Error.') }
    finally { setGuardando(false) }
  }

  const handleEliminar = async () => {
    setGuardando(true)
    try {
      await usuariosApi.eliminar(sel.id)
      toast.success('Usuario eliminado.')
      cerrar(); cargar()
    } catch (err) {
      const detalle = err.response?.data?.detail || 'Error.'
      toast.error(detalle)
      // Si tiene movimientos (409), cerrar modal y sugerir desactivar
      if (err.response?.status === 409) {
        cerrar()
        setSel(sel)
        setModal('desactivar-sugerido')
      }
    } finally { setGuardando(false) }
  }

  const toggleActivo = async (u, activar) => {
    setGuardando(true)
    try {
      if (activar) {
        await usuariosApi.reactivar(u.id)
        toast.success(`Cuenta de ${u.nombre} reactivada.`)
      } else {
        await usuariosApi.desactivar(u.id)
        toast.success(`Cuenta de ${u.nombre} desactivada. Su acceso es bloqueado de inmediato.`)
      }
      cargar()
    } catch (err) { toast.error(err.response?.data?.detail || 'Error.') }
    finally { setGuardando(false) }
  }

  const activos   = usuarios.filter(u => u.activo)
  const inactivos = usuarios.filter(u => !u.activo)

  return (
    <div>
      <PageHeader titulo="Usuarios" subtitulo="Administración de accesos y roles">
        <button className="btn btn-primary" onClick={abrirCrear}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Plus size={15} /> Nuevo Usuario
        </button>
      </PageHeader>

      {cargando ? <Spinner /> : (
        <>
          {/* ── Usuarios activos ─────────────────────────────── */}
          <div className="card" style={{ padding: 0, marginBottom: '1.2rem' }}>
            <div style={{ padding: '0.8rem 1.2rem', borderBottom: '1px solid var(--border)', fontWeight: 600, fontSize: '0.88rem' }}>
              Cuentas activas ({activos.length})
            </div>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr><th>ID</th><th>Nombre</th><th>Correo</th><th>Rol</th><th>Creado</th><th>Acciones</th></tr>
                </thead>
                <tbody>
                  {activos.length === 0
                    ? <tr><td colSpan={6}><EmptyState mensaje="No hay usuarios activos." /></td></tr>
                    : activos.map(u => (
                      <tr key={u.id}>
                        <td className="muted">#{u.id}</td>
                        <td style={{ fontWeight: 500 }}>{u.nombre}</td>
                        <td className="muted">{u.correo}</td>
                        <td><Badge tipo={u.rol} /></td>
                        <td className="muted">{u.creado_en?.slice(0, 10)}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.4rem' }}>
                            <button className="btn btn-secondary btn-sm" title="Editar"
                              onClick={() => abrirEditar(u)}>
                              <Pencil size={12} />
                            </button>
                            {u.id !== yo?.id && (
                              <>
                                <button className="btn btn-secondary btn-sm" title="Desactivar cuenta"
                                  onClick={() => toggleActivo(u, false)} disabled={guardando}
                                  style={{ color: 'var(--amber)' }}>
                                  <UserX size={13} />
                                </button>
                                <button className="btn btn-danger btn-sm" title="Eliminar definitivamente"
                                  onClick={() => abrirEliminar(u)}>
                                  <Trash2 size={12} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  }
                </tbody>
              </table>
            </div>
          </div>

          {/* ── Usuarios inactivos ───────────────────────────── */}
          {inactivos.length > 0 && (
            <div className="card" style={{ padding: 0, opacity: 0.85 }}>
              <div style={{ padding: '0.8rem 1.2rem', borderBottom: '1px solid var(--border)', fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                Cuentas desactivadas ({inactivos.length})
              </div>
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr><th>ID</th><th>Nombre</th><th>Correo</th><th>Rol</th><th>Creado</th><th>Acciones</th></tr>
                  </thead>
                  <tbody>
                    {inactivos.map(u => (
                      <tr key={u.id} style={{ opacity: 0.65 }}>
                        <td className="muted">#{u.id}</td>
                        <td style={{ fontWeight: 500, textDecoration: 'line-through', color: 'var(--text-muted)' }}>{u.nombre}</td>
                        <td className="muted">{u.correo}</td>
                        <td><Badge tipo={u.rol} /></td>
                        <td className="muted">{u.creado_en?.slice(0, 10)}</td>
                        <td>
                          <button className="btn btn-secondary btn-sm"
                            title="Reactivar cuenta" onClick={() => toggleActivo(u, true)}
                            disabled={guardando}
                            style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: 'var(--green)' }}>
                            <UserCheck size={13} /> Reactivar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ── Modal crear / editar ─────────────────────────────── */}
      <Modal abierto={modal === 'crear' || modal === 'editar'} onCerrar={cerrar}
        titulo={modal === 'crear' ? 'Nuevo Usuario' : 'Editar Usuario'}>
        <form onSubmit={handleGuardar} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div className="form-group">
            <label className="form-label">Nombre completo *</label>
            <input className="form-input" value={form.nombre} required
              onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))} />
          </div>
          {modal === 'crear' && (
            <>
              <div className="form-group">
                <label className="form-label">Correo electrónico *</label>
                <input type="email" className="form-input" value={form.correo} required
                  onChange={e => setForm(f => ({ ...f, correo: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Contraseña * <span style={{ color: 'var(--text-dim)', fontWeight: 400 }}>(mín. 8 caracteres con al menos un número)</span></label>
                <input type="password" className="form-input" value={form.contrasena} required minLength={8}
                  onChange={e => setForm(f => ({ ...f, contrasena: e.target.value }))} />
              </div>
            </>
          )}
          <div className="form-group">
            <label className="form-label">Rol</label>
            <select className="form-select" value={form.rol}
              onChange={e => setForm(f => ({ ...f, rol: e.target.value }))}>
              <option>Empleado</option>
              <option>Administrador</option>
            </select>
          </div>
          <button className="btn btn-primary btn-full" type="submit" disabled={guardando}>
            {guardando ? 'Guardando...' : modal === 'crear' ? 'Crear Usuario' : 'Guardar Cambios'}
          </button>
        </form>
      </Modal>

      {/* ── Modal confirmar eliminación ──────────────────────── */}
      <Modal abierto={modal === 'eliminar'} onCerrar={cerrar} titulo="Eliminar Usuario">
        <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
          ⚠️ ¿Eliminar permanentemente a <strong>{sel?.nombre}</strong>?
          Esta acción no se puede deshacer.
        </div>
        <div style={{ background: 'var(--bg-card2)', borderRadius: '6px', padding: '0.8rem', marginBottom: '1.2rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          💡 <strong>¿El empleado tiene registros en el sistema?</strong> Considera usar
          el botón <strong>Desactivar</strong> (<UserX size={12} style={{ verticalAlign: 'middle' }} />) en lugar de eliminar.
          Esto bloquea su acceso sin perder el historial de movimientos.
        </div>
        <div style={{ display: 'flex', gap: '0.8rem' }}>
          <button className="btn btn-secondary btn-full" onClick={cerrar}>Cancelar</button>
          <button className="btn btn-danger btn-full" onClick={handleEliminar} disabled={guardando}>
            {guardando ? 'Eliminando...' : 'Eliminar definitivamente'}
          </button>
        </div>
      </Modal>

      {/* ── Modal sugerencia de desactivar (si tiene movimientos) ── */}
      <Modal abierto={modal === 'desactivar-sugerido'} onCerrar={cerrar}
        titulo="No se puede eliminar">
        <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
          ⚠️ <strong>{sel?.nombre}</strong> tiene movimientos de inventario registrados
          y no puede ser eliminado.
        </div>
        <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: '1.2rem' }}>
          Puedes desactivar su cuenta en su lugar. Esto bloquea el acceso de inmediato
          (incluso tokens activos son rechazados), pero conserva el historial de movimientos.
        </p>
        <div style={{ display: 'flex', gap: '0.8rem' }}>
          <button className="btn btn-secondary btn-full" onClick={cerrar}>Cerrar</button>
          <button className="btn btn-primary btn-full"
            onClick={() => { toggleActivo(sel, false); cerrar() }}
            disabled={guardando}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
            <UserX size={14} /> Desactivar cuenta
          </button>
        </div>
      </Modal>
    </div>
  )
}
