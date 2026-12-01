import { useCallback, useEffect, useRef, useState } from 'react'
import { textoDelError } from '../api/errores'
import { listarPlatos, type PlatoConDisponibilidad } from '../api/platos'
import { normalizar } from './normalizar'
import { useCambioDeDisponibilidad } from './useCambioDeDisponibilidad'

// La lista de disponibilidad sin su forma: la carga, la búsqueda, el filtro por categoría y el cambio de cada plato.
// Encima van dos vistas: la tabla con páginas del Admin (P-10c, DisponibilidadRapida) y la lista compacta del panel
// de Cocina (PanelDeDisponibilidad). Las páginas las pone la tabla, porque el panel scrollea.
export function useListaDeDisponibilidad() {
  const [platos, setPlatos] = useState<PlatoConDisponibilidad[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [categoriaId, setCategoriaId] = useState<number | null>(null)
  // Si se piden dos listas seguidas, vale solo la respuesta de la última.
  const ultimoPedido = useRef(0)

  const recargar = useCallback(() => {
    const numero = ++ultimoPedido.current
    return listarPlatos()
      .then((lista) => {
        if (numero !== ultimoPedido.current) return
        setPlatos(lista)
        setError(null)
      })
      .catch((err) => {
        if (numero === ultimoPedido.current) setError(textoDelError(err))
      })
  }, [])

  useEffect(() => {
    recargar()
  }, [recargar])

  const cambio = useCambioDeDisponibilidad(recargar)

  const todas = platos ?? []
  const categorias: { id: number; nombre: string }[] = []
  for (const p of todas) {
    if (!categorias.some((c) => c.id === p.categoria.id)) categorias.push(p.categoria)
  }
  // Si la categoría elegida ya no tiene platos (se dio de baja el último y la lista se recargó), el filtro vuelve a
  // "Todas".
  const categoriaElegida = categorias.some((c) => c.id === categoriaId) ? categoriaId : null
  const texto = normalizar(busqueda.trim())
  const filtrados = todas.filter(
    (p) =>
      (categoriaElegida === null || p.categoria.id === categoriaElegida) &&
      (texto === '' || normalizar(p.nombre).includes(texto)),
  )

  return {
    platos, // null mientras carga la primera vez
    error, // el fallo de la última carga, si lo hubo
    recargar,
    busqueda,
    setBusqueda,
    categorias,
    categoriaElegida,
    setCategoriaId,
    filtrados,
    ...cambio,
  }
}
