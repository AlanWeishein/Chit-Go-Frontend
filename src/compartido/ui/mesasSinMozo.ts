import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { listarMesasSinMozo, type MesaSinMozo } from '../api/alertas'

// La lista de la barra de mesas sin mozo (HU-14), en el marco de Caja y en el del Admin. El hook no se conecta
// solo: conexion.ts admite un solo useEnVivo a la vez, y en Caja la conexión ya es del marco (la cola de
// aprobación). Cada marco suma el topic `alertas` a su useEnVivo y llama a recargar() con cada MESA_SIN_MOZO, al
// conectar y al reconectar. La barra se arma siempre con el GET, nunca con el evento (RNF-08).
export function useMesasSinMozo(localId: number | undefined) {
  const [mesas, setMesas] = useState<MesaSinMozo[]>([])
  // Si salen dos pedidos seguidos, vale solo el último: una respuesta vieja que llega tarde no pisa.
  const ultimoPedido = useRef(0)

  const recargar = useCallback(() => {
    if (localId === undefined) return // el Gerente/Dueño no tiene local: el GET le da 403
    const este = ++ultimoPedido.current
    listarMesasSinMozo()
      .then((lista) => {
        if (este !== ultimoPedido.current) return
        // El back ordena el número como texto ("1", "21", "3"); acá va como en las mesas del Admin ("1", "3", "21").
        setMesas([...lista].sort((a, b) => a.numero.localeCompare(b.numero, 'es', { numeric: true })))
      })
      .catch(() => {
        // Como el contador de Caja: si no se pudo traer, no se muestra una lista vieja.
        if (este === ultimoPedido.current) setMesas([])
      })
  }, [localId])

  return { mesas, recargar }
}

// Para que una pantalla del Admin vuelva a pedir la barra después de cambiar algo que la mueve (las mesas, el
// turno o las ausencias de un mozo). Afuera del marco no hace nada.
export const ContextoMesasSinMozo = createContext<() => void>(() => undefined)

export function useRecargarMesasSinMozo(): () => void {
  return useContext(ContextoMesasSinMozo)
}

// "La mesa 5 no tiene mozo de turno", "Las mesas 5 y 6 no tienen mozo de turno", "Las mesas 4, 5 y 6 …".
// Sin punto final, como el texto del evento que manda el back.
export function textoDeMesasSinMozo(mesas: MesaSinMozo[]): string {
  const numeros = mesas.map((m) => m.numero)
  if (numeros.length === 1) return `La mesa ${numeros[0]} no tiene mozo de turno`
  return `Las mesas ${numeros.slice(0, -1).join(', ')} y ${numeros[numeros.length - 1]} no tienen mozo de turno`
}
