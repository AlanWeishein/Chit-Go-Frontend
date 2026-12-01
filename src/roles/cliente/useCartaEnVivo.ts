import { useEffect, useRef, useState } from 'react'
import { conectar, desconectar } from '../../compartido/ws/conexion'
import type { Conexion } from './useSeguimiento'

export interface AvisosDeLaCarta {
  // Al conectar y en cada reconexión: lo que pasó mientras estaba cortado se pierde, así que se vuelve a pedir todo.
  alConectar: () => void
  // PLATO_BAJA o PLATO_DISPONIBLE: se vuelve a pedir la carta, con los filtros que estén puestos.
  alCambiarUnPlato: () => void
  // CUENTA_CERRADA: Caja cerró la cuenta de esta mesa.
  alCerrarseLaCuenta: () => void
  // CAMBIO_DE_ANFITRION: el anfitrión se fue y la mesa pasó a otra sesión (ST-36). El aviso no dice a quién: cada
  // celular vuelve a pedir su estado y ve si ahora le toca a él.
  alCambiarElAnfitrion: () => void
}

function tipoDe(cuerpo: string): string | undefined {
  try {
    const evento = JSON.parse(cuerpo) as { tipo?: unknown }
    return typeof evento.tipo === 'string' ? evento.tipo : undefined
  } catch {
    return undefined
  }
}

// La carta en vivo (ST-41), con la misma forma que useSeguimiento de P-03: la sesión se conecta con su tokenSesion,
// sea anfitrión o lector, y escucha /user/queue/pedido. A diferencia de P-03, acá importa qué aviso llegó, porque
// un plato, el cierre de la cuenta y el cambio de anfitrión hacen cosas distintas. La pantalla se arma siempre con el GET, nunca con el
// evento (RNF-08). Hay una sola conexión en la app: al salir de la carta se cierra y P-03 abre la suya.
export function useCartaEnVivo(tokenSesion: string | null, avisos: AvisosDeLaCarta): Conexion {
  const [conexion, setConexion] = useState<Conexion>('conectando')
  const avisosRef = useRef(avisos)
  useEffect(() => {
    avisosRef.current = avisos
  })

  useEffect(() => {
    if (tokenSesion === null) return
    let activa = true
    conectar(
      { tokenSesion },
      {
        alConectar: (cliente) => {
          if (!activa) return
          setConexion('conectada')
          cliente.subscribe('/user/queue/pedido', (mensaje) => {
            if (!activa) return
            const tipo = tipoDe(mensaje.body)
            if (tipo === 'PLATO_BAJA' || tipo === 'PLATO_DISPONIBLE') avisosRef.current.alCambiarUnPlato()
            else if (tipo === 'CUENTA_CERRADA') avisosRef.current.alCerrarseLaCuenta()
            else if (tipo === 'CAMBIO_DE_ANFITRION') avisosRef.current.alCambiarElAnfitrion()
          })
          avisosRef.current.alConectar()
        },
        alCortarse: () => {
          if (activa) setConexion((c) => (c === 'conectando' ? c : 'reconectando'))
        },
      },
    )
    return () => {
      activa = false
      desconectar()
    }
  }, [tokenSesion])

  return conexion
}
