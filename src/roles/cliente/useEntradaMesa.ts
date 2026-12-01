import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import {
  consultarMesa,
  entrarALaMesa,
  obtenerEstadoDeSesion,
  traducirError,
  type SesionMesa,
} from '../../compartido/api/cliente'
import { borrarCarritoGuardado } from './useCarrito'

export type Entrada =
  | { estado: 'cargando' }
  | { estado: 'mesa-inexistente' } // P-35b
  | { estado: 'mesa-no-disponible'; numero: string } // P-35
  | { estado: 'error' }
  | { estado: 'lista'; numero: string; sesion: SesionMesa }

type EntradaLista = Extract<Entrada, { estado: 'lista' }>

// Las mesas cuya cuenta cerró Caja mientras este celular la miraba (ST-41). Viven en memoria a propósito: duran
// mientras se va y viene entre P-01, P-02 y P-03, y se pierden al recargar o al volver a escanear el QR, que abren
// una cuenta nueva (decidido el 30/11). Con la mesa acá, la entrada no vuelve a llamar al back: un POST de sesión
// con la cuenta cerrada abre otra cuenta, y eso es justo lo que se descartó.
const cerradas = new Map<string, EntradaLista>()
const suscriptos = new Set<() => void>()

function suscribir(aviso: () => void) {
  suscriptos.add(aviso)
  return () => {
    suscriptos.delete(aviso)
  }
}

// Si la cuenta de esta sesión ya se cerró. Para los 409 que no dicen por qué (enviar, llamar al mozo): en vez de
// comparar el texto del detail se pregunta el estado, como P-02b vuelve a pedir la carta. Si falla, no se sabe: false.
export async function cuentaYaCerrada(tokenSesion: string): Promise<boolean> {
  try {
    return (await obtenerEstadoDeSesion(tokenSesion)).cuentaEstado === 'CERRADA'
  } catch {
    return false
  }
}

// La entrada a la mesa, que usan la carta (P-01), el pedido (P-02) y la cuenta (P-03). Entrar directo a P-02 o
// recargarla no abre otra sesión: el back reconoce el token que este celular guardó para esa mesa.
export function useEntradaMesa(token: string) {
  const [entrada, setEntrada] = useState<Entrada>(() => cerradas.get(token) ?? { estado: 'cargando' })
  const [intento, setIntento] = useState(0)
  const cerrada = useSyncExternalStore(suscribir, () => cerradas.get(token))

  // Primero se mira la mesa, así una inhabilitada (P-35) o un QR que no existe (P-35b) no abren nada.
  // Después va la sesión: si el celular ya tenía una en esa cuenta, el back le devuelve la misma.
  useEffect(() => {
    const yaCerrada = cerradas.get(token)
    if (yaCerrada !== undefined) {
      setEntrada(yaCerrada)
      return
    }
    let activo = true
    setEntrada({ estado: 'cargando' })
    ;(async () => {
      let numero: string | null = null
      try {
        const mesa = await consultarMesa(token)
        numero = mesa.numero
        if (!mesa.disponible) {
          if (activo) setEntrada({ estado: 'mesa-no-disponible', numero })
          return
        }
        const sesion = await entrarALaMesa(token)
        if (activo) setEntrada({ estado: 'lista', numero, sesion })
      } catch (err) {
        if (!activo) return
        const { motivo } = traducirError(err)
        if (motivo === 'mesa-inexistente') setEntrada({ estado: 'mesa-inexistente' })
        else if (motivo === 'mesa-no-disponible' && numero !== null) setEntrada({ estado: 'mesa-no-disponible', numero })
        else setEntrada({ estado: 'error' })
      }
    })()
    return () => {
      activo = false
    }
  }, [token, intento])

  // Caja cerró la cuenta: el carrito ya no se puede mandar y se borra, y todas las pantallas de la mesa pasan a
  // modo lectura con el aviso.
  const marcarCuentaCerrada = useCallback(() => {
    if (entrada.estado !== 'lista' || cerradas.has(token)) return
    cerradas.set(token, entrada)
    borrarCarritoGuardado(token)
    suscriptos.forEach((aviso) => aviso())
  }, [token, entrada])

  // "Me voy" (ST-36): el rol de esta sesión cambió y la pantalla pasa de anfitrión a lector, o al revés, sin
  // recargar. Es el mismo tokenSesion: no se abre otra sesión, solo cambia la marca.
  const cambiarRol = useCallback((esIniciador: boolean) => {
    setEntrada((actual) =>
      actual.estado === 'lista' && actual.sesion.esIniciador !== esIniciador
        ? { ...actual, sesion: { ...actual.sesion, esIniciador } }
        : actual,
    )
  }, [])

  return {
    entrada,
    cuentaCerrada: cerrada !== undefined,
    marcarCuentaCerrada,
    cambiarRol,
    reintentar: () => setIntento((n) => n + 1),
    mesaInexistente: () => setEntrada({ estado: 'mesa-inexistente' }),
  }
}
