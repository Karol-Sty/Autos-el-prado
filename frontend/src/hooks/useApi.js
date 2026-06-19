/**
 * hooks/useApi.js
 * 
 * Hook genérico para llamadas a la API con estado loading/error/data.
 *
 * Uso:
 *   const { data, loading, error, ejecutar } = useApi(autopartesApi.listar)
 *   useEffect(() => { ejecutar() }, [])
 */

import { useState, useCallback } from 'react'
import toast from 'react-hot-toast'

export function useApi(apiFn, options = {}) {
  const { mensajeExito, mensajeError, ejecutarAlMontar = false } = options

  const [data,    setData]    = useState(null)
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState(null)

  const ejecutar = useCallback(async (...args) => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiFn(...args)
      setData(res.data)
      if (mensajeExito) toast.success(mensajeExito)
      return res.data
    } catch (err) {
      const msg = err.response?.data?.detail || mensajeError || 'Error al procesar la solicitud.'
      setError(msg)
      toast.error(typeof msg === 'string' ? msg : JSON.stringify(msg))
      throw err
    } finally {
      setLoading(false)
    }
  }, [apiFn, mensajeExito, mensajeError])

  return { data, loading, error, ejecutar, setData }
}
