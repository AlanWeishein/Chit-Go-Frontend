// El marco de todas las pantallas de Caja (tablet, 1024 × 768): el menú lateral de P-08 y, a la derecha, la
// pantalla de cada ruta. El padding de la derecha lo pone cada pantalla.
// También trae la cola de aprobación (la usan el contador del menú y la pantalla de Aprobación) y, arriba de la
// pantalla, la barra de mesas sin mozo (HU-14). Las dos se actualizan por la única conexión en vivo de Caja.
import { useCallback, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useSesion } from '../../../compartido/sesion/SesionContext'
import BarraMesasSinMozo from '../../../compartido/ui/BarraMesasSinMozo'
import iconoDisponibilidad from '../../../compartido/ui/iconos/box.svg'
import iconoAprobacion from '../../../compartido/ui/iconos/check-18.svg'
import iconoAprobados from '../../../compartido/ui/iconos/chef-18.svg'
import iconoSalir from '../../../compartido/ui/iconos/logout.svg'
import iconoCuentas from '../../../compartido/ui/iconos/receipt.svg'
import iconoUsuarios from '../../../compartido/ui/iconos/users.svg'
import { useMesasSinMozo } from '../../../compartido/ui/mesasSinMozo'
import { useEnVivo } from '../../../compartido/ws/useEnVivo'
import type { DatosCaja } from '../datosCaja'
import { useColaDeAprobacion } from '../useColaDeAprobacion'

const secciones = [
  { a: '/caja/pedidos', texto: 'Aprobación', icono: iconoAprobacion },
  { a: '/caja/cuentas', texto: 'Cuentas', icono: iconoCuentas },
  { a: '/caja/disponibilidad', texto: 'Disponibilidad rápida', icono: iconoDisponibilidad },
  { a: '/caja/aprobados', texto: 'Pedidos aprobados', icono: iconoAprobados },
]

const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primario'

// En el Mockup el ícono va en `texto` si la sección está abierta y en `secundario` si no. El SVG trae un solo
// color, así que se usa como máscara y el color lo pone el token.
function IconoDeSeccion({ src, activo }: { src: string; activo: boolean }) {
  const mascara = `url("${src}") center / contain no-repeat`
  return (
    <span
      aria-hidden="true"
      className={`size-[18px] shrink-0 ${activo ? 'bg-texto' : 'bg-secundario'}`}
      style={{ mask: mascara, WebkitMask: mascara }}
    />
  )
}

export default function MarcoCaja() {
  const { sesion, cerrar } = useSesion()
  const [saliendo, setSaliendo] = useState(false)
  const localId = sesion?.local?.id
  const cola = useColaDeAprobacion()
  const mesasSinMozo = useMesasSinMozo(localId)
  const { recargar: recargarCola } = cola
  const { recargar: recargarMesas } = mesasSinMozo

  // Un evento de pedidos no recalcula las mesas sin mozo (el back pregunta mesa por mesa), y una alerta no vuelve a
  // pedir la cola. Al conectar y al reconectar llega sin topic y se piden las dos.
  const recargar = useCallback(
    (topic?: string) => {
      if (topic !== 'alertas') recargarCola()
      if (topic !== 'caja/pedidos') recargarMesas()
    },
    [recargarCola, recargarMesas],
  )
  useEnVivo(localId, ['caja/pedidos', 'alertas'], recargar)

  if (!sesion) return null

  // Si la cola no se pudo traer, no se muestra un número viejo.
  const contadores: Record<string, number> = { '/caja/pedidos': cola.error ? 0 : cola.pedidos.length }

  // Al cerrar, la sesión queda en null y RutaProtegida manda sola a la lista de nombres de Caja.
  async function salir() {
    setSaliendo(true)
    await cerrar().catch(() => undefined)
  }

  return (
    // Al imprimir el marco no se dibuja (ver el aside) y la pantalla deja de ser de alto fijo, para que el ticket no se corte.
    <div className="flex h-dvh overflow-hidden bg-fondo font-inter text-texto print:block print:h-auto print:overflow-visible print:bg-transparent">
      <aside className="flex w-52 shrink-0 flex-col gap-1.5 overflow-y-auto bg-linea px-3.5 pt-[22px] pb-[18px] print:hidden">
        <div className="mb-[18px] flex items-center gap-2 px-1">
          <p className="titulo text-xl leading-[normal]">Chit&Go</p>
          <p className="rounded-md px-[9px] py-1 text-xs leading-[normal] font-medium">Caja</p>
        </div>

        <nav aria-label="Secciones de Caja" className="flex flex-col gap-1.5">
          {secciones.map((s) => (
            <NavLink
              key={s.a}
              to={s.a}
              className={({ isActive }) =>
                // El borde del ítem abierto corre el contenido 1.5 px, como en el Mockup; los otros lo compensan
                // con el padding para que "Disponibilidad rápida" entre en un renglón.
                `flex h-11 items-center gap-2.5 rounded-[10px] border-[1.5px] text-[13px] whitespace-nowrap ${foco} ${
                  isActive ? 'border-primario bg-tarjeta px-3 font-medium' : 'border-transparent px-[10.5px]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <IconoDeSeccion src={s.icono} activo={isActive} />
                  {s.texto}
                  {contadores[s.a] > 0 && (
                    <span className="ml-auto rounded-full bg-primario px-[7px] py-0.5 text-[11px] leading-[normal] font-semibold tracking-[0.66px] text-texto-boton">
                      {contadores[s.a]}
                      <span className="sr-only"> {contadores[s.a] === 1 ? 'pendiente' : 'pendientes'}</span>
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="min-h-4 flex-1" />

        <button
          type="button"
          onClick={salir}
          disabled={saliendo}
          className={`mb-2 -ml-1 flex h-11 items-center gap-2 self-start rounded-[14px] px-1 text-sm font-semibold underline disabled:opacity-50 ${foco}`}
        >
          <img src={iconoUsuarios} alt="" />
          Cambiar de usuario
        </button>
        <p className="truncate text-[13px] leading-[normal] font-medium">{sesion.nombre}</p>
        <p className="text-[13px] leading-[normal]">Caja</p>
        <button
          type="button"
          onClick={salir}
          disabled={saliendo}
          className={`flex h-11 shrink-0 items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-primario px-[18px] text-[15px] font-semibold text-primario disabled:opacity-50 ${foco}`}
        >
          <img src={iconoSalir} alt="" />
          Cerrar turno
        </button>
      </aside>

      {/* La barra va arriba y afuera del main, así no se va al bajar en la pantalla. */}
      <div className="flex min-w-0 flex-1 flex-col print:block">
        <BarraMesasSinMozo mesas={mesasSinMozo.mesas} />
        <main className="min-h-0 flex-1 overflow-y-auto print:overflow-visible">
          <Outlet context={{ cola } satisfies DatosCaja} />
        </main>
      </div>
    </div>
  )
}
