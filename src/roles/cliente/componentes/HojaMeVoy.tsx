import { useEffect, useRef } from 'react'
import iconoAviso from '../../../compartido/ui/iconos/alert.svg'
import iconoVolver from '../../../compartido/ui/iconos/arrow-l-primario.svg'
import iconoSalir from '../../../compartido/ui/iconos/logout.svg'
import { cantidadDePlatos } from '../formato'

// La confirmación de "Me voy" (ST-36), como hoja desde abajo. Es el mismo <dialog> modal que HojaPedirCuenta: el
// foco queda adentro, Escape la cierra y el fondo oscuro es la única excepción a la paleta (DESIGN.md). Sin sombra.
// platos: los que hay en el carrito sin mandar, que se pierden al irse. error: lo que dijo el back si no dejó irse
// (nadie más conectado, cuenta cerrada) o que no se pudo; la hoja queda abierta y el carrito, como estaba.
export default function HojaMeVoy({
  platos,
  saliendo,
  error,
  onConfirmar,
  onVolver,
}: {
  platos: number
  saliendo: boolean
  error: string | null
  onConfirmar: () => void
  onVolver: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const volver = useRef<HTMLButtonElement>(null)

  // showModal deja el foco en el primer botón: se pasa a "Volver", que no hace nada, así un Enter apurado no saca a
  // nadie de la mesa. Al cerrar, el foco vuelve al botón que abrió la hoja (si sigue en pantalla) y no queda en el body.
  useEffect(() => {
    const dialogo = ref.current
    const abrio = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (dialogo && !dialogo.open) dialogo.showModal()
    volver.current?.focus()
    return () => {
      dialogo?.close()
      if (abrio?.isConnected) abrio.focus()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby="hoja-me-voy-titulo"
      onCancel={(e) => {
        e.preventDefault()
        if (!saliendo) onVolver()
      }}
      className="mx-auto mt-auto mb-0 w-full max-w-lg rounded-t-[28px] rounded-b-[20px] bg-tarjeta px-6 pt-7 pb-9 font-inter text-texto backdrop:bg-[rgba(0,0,0,0.42)]"
    >
      <div className="flex flex-col gap-4">
        <h2 id="hoja-me-voy-titulo" className="titulo text-2xl leading-[1.2] text-texto">
          ¿Te vas de la mesa?
        </h2>
        <p className="text-[15px] leading-[1.4] text-secundario">
          La mesa le queda a quien entró después de vos, y va a poder pedir. Los pedidos que ya mandaste siguen en la
          cuenta.
        </p>
        {platos > 0 && (
          <p className="flex items-start gap-3 rounded-[14px] bg-linea p-3.5 text-[13px] leading-[1.4] text-texto">
            <img src={iconoAviso} alt="" width={20} height={20} className="shrink-0" />
            Tenés {cantidadDePlatos(platos)} en el carrito sin mandar. Si te vas, se pierden.
          </p>
        )}
        {/* El 409 de "nadie más conectado" trae su texto del back. role="alert" para que se lea al aparecer. */}
        {error !== null && (
          <p
            role="alert"
            className="flex items-start gap-3 rounded-[14px] border-[1.5px] border-primario bg-tarjeta p-3.5 text-[13px] leading-[1.4] text-texto"
          >
            <img src={iconoAviso} alt="" width={20} height={20} className="shrink-0" />
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={onConfirmar}
          disabled={saliendo}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-primario px-[18px] text-[15px] font-semibold text-texto-boton"
        >
          {/* No hay ícono de salir en blanco en el set: el de primario se pasa a blanco con un filtro. */}
          <img src={iconoSalir} alt="" width={20} height={20} className="brightness-0 invert" />
          {saliendo ? 'Saliendo…' : 'Sí, me voy'}
        </button>
        <button
          type="button"
          onClick={onVolver}
          disabled={saliendo}
          ref={volver}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-primario px-[18px] text-[15px] font-semibold text-primario"
        >
          <img src={iconoVolver} alt="" width={20} height={20} />
          Volver
        </button>
      </div>
    </dialog>
  )
}
