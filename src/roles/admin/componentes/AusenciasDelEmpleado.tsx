import { useState } from 'react'
import {
  borrarAusencia,
  cambiarFinDeAusencia,
  type Ausencia,
  type EmpleadoDetalle,
  type TipoAusencia,
} from '../../../compartido/api/empleados'
import { statusDe, textoDelError } from '../../../compartido/api/errores'
import iconoMas from '../../../compartido/ui/iconos/plus.svg'
import iconoBorrar from '../../../compartido/ui/iconos/trash.svg'
import iconoTerminar from '../../../compartido/ui/iconos/x.svg'
import { comoTerminar, hoyDelLocal, periodoDe, textoDeTipo } from '../datosDeEmpleado'
import ConfirmarBorrarAusencia from './ConfirmarBorrarAusencia'

const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primario'

// Con artículo, para el título de la confirmación: "¿Borrar las vacaciones de Ana?".
const CON_ARTICULO: Record<TipoAusencia, string> = {
  VACACIONES: 'las vacaciones',
  FRANCO: 'el franco',
  BAJA_TEMPORAL: 'la baja temporal',
}

// La tarjeta "Ausencias" de P-23c (HU-14). El "Quitar" del Mockup se parte en dos (comoTerminar):
// - Una que ya empezó lleva "Terminar": le pone `hasta` en ayer, así el empleado entra desde hoy (opción A, Eze,
//   2026-11-21) y queda de cuándo a cuándo faltó (ST-22).
// - Una que empieza hoy o más adelante lleva "Borrar", con confirmación: el back no acepta un `hasta` antes de
//   `desde`, así que no se puede terminar (Eze, 2026-11-30, ST-41).
export default function AusenciasDelEmpleado({
  empleado,
  soloLectura,
  deshabilitado,
  alPedirCarga,
  alTerminar,
  alBorrar,
  alFallar,
}: {
  empleado: EmpleadoDetalle
  soloLectura: boolean
  deshabilitado: boolean
  alPedirCarga: () => void // el diálogo va afuera del <form> del formulario
  alTerminar: () => void
  alBorrar: () => void
  alFallar: (texto: string, recargar: boolean) => void // recargar: el detalle que se ve quedó viejo
}) {
  const [terminando, setTerminando] = useState<number | null>(null)
  const [aBorrar, setABorrar] = useState<Ausencia | null>(null)
  const [borrando, setBorrando] = useState(false)
  const hoy = hoyDelLocal()

  async function terminar(ausenciaId: number, hasta: string) {
    if (terminando !== null) return
    setTerminando(ausenciaId)
    try {
      await cambiarFinDeAusencia(empleado.id, ausenciaId, hasta)
      alTerminar()
    } catch (err) {
      alFallar(textoDelError(err), false)
    } finally {
      setTerminando(null)
    }
  }

  async function borrar(ausencia: Ausencia) {
    if (borrando) return
    setBorrando(true)
    try {
      await borrarAusencia(empleado.id, ausencia.id)
      setABorrar(null)
      alBorrar()
    } catch (err) {
      setABorrar(null)
      // 409: ya empezó (pasó la medianoche con la pantalla abierta) o lo dieron de baja; 404: ya no está. En los
      // dos casos lo que se ve quedó viejo y se vuelve a pedir el detalle.
      const status = statusDe(err)
      alFallar(textoDelError(err), status === 409 || status === 404)
    } finally {
      setBorrando(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-linea p-[18px]">
      <h2 className="text-[16px] leading-[normal] font-semibold">Ausencias</h2>
      {empleado.ausencias.length === 0 ? (
        <p className="text-[13px]">No tiene ausencias cargadas.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {empleado.ausencias.map((a) => {
            const fin = comoTerminar(a, hoy)
            return (
              <li key={a.id} className="flex items-center gap-2 rounded-xl bg-tarjeta px-3 py-2.5 leading-[normal]">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="text-[15px]">{textoDeTipo(a.tipo)}</p>
                  <p className="text-[13px] text-secundario">{periodoDe(a)}</p>
                </div>
                {fin.accion === 'terminar' && !soloLectura && (
                  <button
                    type="button"
                    disabled={terminando !== null || deshabilitado}
                    onClick={() => void terminar(a.id, fin.hasta)}
                    aria-label={`Terminar ${textoDeTipo(a.tipo).toLowerCase()}, ${periodoDe(a)}`}
                    className={`flex h-11 shrink-0 items-center gap-1.5 rounded-[14px] px-2 text-[14px] font-semibold disabled:opacity-[.38] ${foco}`}
                  >
                    <img src={iconoTerminar} alt="" width={18} height={18} />
                    {terminando === a.id ? 'Terminando…' : 'Terminar'}
                  </button>
                )}
                {fin.accion === 'borrar' && !soloLectura && (
                  <button
                    type="button"
                    disabled={terminando !== null || borrando || deshabilitado}
                    onClick={() => setABorrar(a)}
                    aria-label={`Borrar ${textoDeTipo(a.tipo).toLowerCase()}, ${periodoDe(a)}`}
                    className={`flex h-11 shrink-0 items-center gap-1.5 rounded-[14px] px-2 text-[14px] font-semibold disabled:opacity-[.38] ${foco}`}
                  >
                    <img src={iconoBorrar} alt="" width={18} height={18} />
                    Borrar
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {!soloLectura && (
        <button
          type="button"
          onClick={alPedirCarga}
          disabled={deshabilitado}
          className={`flex h-11 w-full items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-primario px-[18px] text-[15px] font-semibold text-primario disabled:opacity-[.38] ${foco}`}
        >
          <img src={iconoMas} alt="" width={20} height={20} />
          Cargar ausencia
        </button>
      )}
      <p className="text-[12px] leading-[1.4]">
        Vacaciones, franco o baja temporal, con vuelta opcional. Mientras dura, no aparece en el login ni cuenta como
        mozo de turno. Terminarla deja que entre desde hoy; una que empieza hoy o más adelante se borra.
      </p>
      {aBorrar && (
        <ConfirmarBorrarAusencia
          tipo={CON_ARTICULO[aBorrar.tipo]}
          nombre={empleado.nombre}
          periodo={periodoDe(aBorrar)}
          borrando={borrando}
          alVolver={() => setABorrar(null)}
          alConfirmar={() => void borrar(aBorrar)}
        />
      )}
    </div>
  )
}
