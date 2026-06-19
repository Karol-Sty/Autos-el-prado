/**
 * App.jsx
 */

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { Layout, SoloAdmin } from './components/layout/Layout'

import Login          from './pages/Login'
import Dashboard      from './pages/Dashboard'
import Inventario     from './pages/Inventario'
import Movimientos    from './pages/Movimientos'
import Alertas        from './pages/Alertas'
import Historial      from './pages/Historial'
import Prediccion     from './pages/Prediccion'
import Usuarios       from './pages/Usuarios'
import Auditoria      from './pages/Auditoria'
import Perfil         from './pages/Perfil'
import ImportarLote   from './pages/ImportarLote'
import Compatibilidad from './pages/Compatibilidad'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />

          <Route element={<Layout />}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard"      element={<Dashboard />} />
            <Route path="/inventario"     element={<Inventario />} />
            <Route path="/movimientos"    element={<Movimientos />} />
            <Route path="/alertas"        element={<Alertas />} />
            <Route path="/historial"      element={<Historial />} />
            <Route path="/perfil"         element={<Perfil />} />

            {/* Solo admin */}
            <Route path="/prediccion"     element={<SoloAdmin><Prediccion /></SoloAdmin>} />
            <Route path="/usuarios"       element={<SoloAdmin><Usuarios /></SoloAdmin>} />
            <Route path="/auditoria"      element={<SoloAdmin><Auditoria /></SoloAdmin>} />
            <Route path="/importar-lote"  element={<SoloAdmin><ImportarLote /></SoloAdmin>} />
            <Route path="/compatibilidad" element={<SoloAdmin><Compatibilidad /></SoloAdmin>} />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
